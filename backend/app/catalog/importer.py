"""
Import the BI Paints stock statement (Excel) into the catalog_ tables.

Run from the backend/ folder:

    # 1. Check only (nothing is saved):
    python -m app.catalog.importer "C:/path/stock.xlsx" --dry-run

    # 2. Import for real:
    python -m app.catalog.importer "C:/path/stock.xlsx" --as-of 2026-09-12

What it does
1. Finds the sheet whose header row has "PRODUCT SKU" (or use --sheet).
2. Checks every row. A row with a problem is SKIPPED and listed in the
   report (same checks as the "Corrections Needed" sheet), so wrong data
   never reaches the website.
3. Saves the good rows: products, shades, SKUs, factories, and stock.

Safe to run again: products/shades/SKUs are updated in place (matched by SKU),
and the stock of this business is REPLACED by the new file's stock, in one
transaction (all or nothing).

Which product does an item code belong to? See data/bi_paints_products.csv.
A new item code must be added there first, otherwise its rows are skipped.
"""

import argparse
import collections
import csv
import re
import sys
from dataclasses import dataclass
from decimal import Decimal, InvalidOperation
from pathlib import Path

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.catalog.data.is_colours import APPROX_HEX
from app.catalog.data.ral_colours import RAL_HEX
from app.catalog.models import Business, Category, Factory, Product, Shade, Stock, Variant

PRODUCTS_CSV = Path(__file__).parent / "data" / "bi_paints_products.csv"
BUSINESS_SLUG, BUSINESS_NAME = "bi-paints", "BI Paints"

FACTORY_RE = re.compile(r"^B\d{3}$")
PACK_IN_NAME_RE = re.compile(r"^\s*(\d+)\s*LT\b", re.IGNORECASE)
SHADE_TOKEN_RE = re.compile(r"\bRAL\s*-?\s*\d{4}\b|\bIS\s*\d{2,3}\b", re.IGNORECASE)
FACTORY_SUFFIX_RE = re.compile(r"\s+B00\d\s*$")
# Words that describe the product, not the colour (removed from shade names).
PRODUCT_WORDS = {"-", "DELIGHT", "GLOSS", "ENAMEL", "ENAMAL", "ENAME"}
KEEP_UPPER = {"PO", "DA", "RAL", "IS", "UNP", "AS", "MIO", "CUI", "HR", "QD"}


# ----------------------------------------------------------------- data types
@dataclass(frozen=True)
class SheetRow:
    sr: int
    item_code: str
    factory: str
    sku: str
    name: str
    litres: Decimal
    curing_agent: str | None


@dataclass(frozen=True)
class ProductInfo:
    slug: str
    name: str
    category: str


@dataclass
class Problem:
    sr: int
    name: str
    reason: str


# -------------------------------------------------------------- read the file
def _text(value) -> str:
    if value is None:
        return ""
    if isinstance(value, float) and value.is_integer():
        value = int(value)  # Excel may store 64807001 as 64807001.0
    text = str(value).strip()
    return "" if text in ("-", "NA") else text


def _litres(value) -> Decimal:
    text = _text(value).replace(",", "")
    if not text:
        return Decimal("0")
    try:
        return Decimal(text)
    except InvalidOperation:
        raise ValueError(f"not a number: {value!r}") from None


def read_sheet(path: str | Path, sheet: str | None = None) -> list[SheetRow]:
    """Read the stock rows from the Excel file."""
    from openpyxl import load_workbook  # only needed for importing

    wb = load_workbook(path, read_only=True, data_only=True)
    sheets = [wb[sheet]] if sheet else wb.worksheets
    for ws in sheets:
        rows = list(ws.iter_rows(values_only=True))
        for h, header in enumerate(rows):
            names = [_text(c).upper() for c in header]
            if "PRODUCT SKU" in names and "ITEM NAME" in names:
                return _parse_rows(names, rows[h + 1:])
    raise ValueError("No sheet with a 'PRODUCT SKU' header row was found.")


def _parse_rows(header: list[str], rows) -> list[SheetRow]:
    def col(*titles: str) -> int:
        for t in titles:
            if t in header:
                return header.index(t)  # first match (the sheet has two "DRUM" columns)
        raise ValueError(f"Column {titles[0]!r} not found in header {header}")

    c_sr, c_code = col("SR. NO.", "SR NO"), col("ITEM CODE")
    c_fac, c_sku = col("FECTORY", "FACTORY"), col("PRODUCT SKU")
    c_name, c_ltr = col("ITEM NAME"), col("TOTAL STOCK IN LTR", "TOTAL STOCK")
    c_cur = col("CURING AGENTS", "CURING AGENT")

    out = []
    for r in rows:
        r = list(r) + [None] * (len(header) - len(r))
        sr = _text(r[c_sr])
        if not sr.isdigit():
            continue  # blank lines, TOTAL lines ...
        out.append(SheetRow(
            sr=int(sr), item_code=_text(r[c_code]), factory=_text(r[c_fac]).upper(),
            sku=_text(r[c_sku]), name=" ".join(_text(r[c_name]).split()),
            litres=_litres(r[c_ltr]), curing_agent=_text(r[c_cur]) or None,
        ))
    return out


def load_product_map(path: Path = PRODUCTS_CSV) -> dict[str, ProductInfo]:
    with open(path, encoding="utf-8", newline="") as f:
        return {
            row["item_code"].strip(): ProductInfo(row["product_slug"].strip(), row["product_name"].strip(), row["category"].strip())
            for row in csv.DictReader(f)
        }


# ---------------------------------------------------------------- the checks
def _base_name(name: str) -> str:
    return FACTORY_SUFFIX_RE.sub("", name)


def validate(rows: list[SheetRow], products: dict[str, ProductInfo]) -> tuple[list[SheetRow], list[Problem]]:
    """Split rows into good ones and problems. A row with any problem is skipped."""
    problems: list[Problem] = []
    bad: set[int] = set()

    def flag(row: SheetRow, reason: str) -> None:
        problems.append(Problem(row.sr, row.name, reason))
        bad.add(row.sr)

    per_sku_factory = collections.Counter((r.sku, r.factory) for r in rows if r.sku)
    names_per_sku = collections.defaultdict(set)
    for r in rows:
        if r.sku:
            names_per_sku[r.sku].add(_base_name(r.name))

    for r in rows:
        if not (r.item_code and r.sku and r.factory):
            flag(r, "missing item code, factory or SKU")
            continue
        if not (r.sku.isdigit() and len(r.sku) == 15):
            flag(r, f"SKU {r.sku} is not 15 digits")
            continue
        if not FACTORY_RE.match(r.factory):
            flag(r, f"factory code {r.factory!r} is not like B001")
        if r.sku[:8] != r.item_code:
            flag(r, f"item code {r.item_code} does not match SKU start {r.sku[:8]}")
        m = PACK_IN_NAME_RE.match(r.name)
        if m and int(m.group(1)) != int(r.sku[-3:]):
            flag(r, f"name says {m.group(1)} L but SKU ends {r.sku[-3:]}")
        name_shades = [int(re.sub(r"\D", "", t)) for t in SHADE_TOKEN_RE.findall(r.name)]
        if name_shades and int(r.sku[8:12]) not in name_shades:
            flag(r, f"name has shade {name_shades[0]} but SKU shade digits are {r.sku[8:12]}")
        if r.litres < 0:
            flag(r, f"negative stock {r.litres} L")
        if per_sku_factory[(r.sku, r.factory)] > 1:
            flag(r, f"SKU {r.sku} appears more than once at {r.factory}")
        if len(names_per_sku[r.sku]) > 1:
            flag(r, f"SKU {r.sku} has {len(names_per_sku[r.sku])} different names")
        if r.sku[:8] not in products:
            flag(r, f"item code {r.sku[:8]} is not in data/bi_paints_products.csv")

    return [r for r in rows if r.sr not in bad], problems


# ------------------------------------------------------- shade name & label
def shade_label(code: str) -> str:
    """'9005' -> 'RAL 9005'; '0356' -> 'IS 356' (Indian Standard shades are 2-3 digits)."""
    return f"IS {int(code)}" if code.startswith("0") else f"RAL {code}"


def _clean_words(name: str, shade_code: str = "") -> list[str]:
    name = PACK_IN_NAME_RE.sub("", _base_name(name))
    name = SHADE_TOKEN_RE.sub(" ", name).replace("/", " ")
    # Drop a bare shade number too: "DA GRAY 632" -> "DA GRAY" (shade code 0632).
    bare = {shade_code, shade_code.lstrip("0")} - {""}
    return [w for w in name.upper().split() if w not in bare]


def shade_names(rows: list[SheetRow], products: dict[str, ProductInfo]) -> dict[str, str]:
    """Guess a colour name per SKU: the words left after the product's common words.

    "20LT BI QD ENAMEL SIGNAL BLUE RAL 5005" -> product words "BI QD ENAMEL" -> "Signal Blue"
    """
    by_product = collections.defaultdict(list)
    for r in rows:
        by_product[products[r.sku[:8]].slug].append(r)

    out = {}
    for group in by_product.values():
        words = [_clean_words(r.name, r.sku[8:12]) for r in group]
        prefix = 0
        if len({tuple(w) for w in words}) > 1:  # common words only mean something with 2+ names
            while all(len(w) > prefix and w[prefix] == words[0][prefix] for w in words):
                prefix += 1
        for r, w in zip(group, words):
            rest = [x for x in w[prefix:]]
            while rest and rest[0] in PRODUCT_WORDS:
                rest.pop(0)
            if rest and len({tuple(x) for x in words}) > 1:
                out[r.sku] = " ".join(x if x in KEEP_UPPER else x.title() for x in rest)
    return out


# --------------------------------------------------------------- save to DB
def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def _get_or_create(db: Session, model, defaults: dict | None = None, **keys):
    obj = db.scalar(select(model).filter_by(**keys))
    if obj is None:
        obj = model(**keys, **(defaults or {}))
        db.add(obj)
        db.flush()  # gives obj an id now
    return obj


def load(db: Session, rows: list[SheetRow], products: dict[str, ProductInfo], as_of: str | None = None) -> dict[str, int]:
    """Save good rows. The caller commits (or rolls back)."""
    business = _get_or_create(db, Business, {"name": BUSINESS_NAME}, slug=BUSINESS_SLUG)
    bid = business.id

    used = {products[r.sku[:8]] for r in rows}
    category_order = list(dict.fromkeys(p.category for p in products.values()))
    categories = {}
    for name in sorted({p.category for p in used}, key=category_order.index):
        cat = _get_or_create(db, Category, {"name": name}, business_id=bid, slug=slugify(name))
        cat.name, cat.sort_order = name, category_order.index(name)
        categories[name] = cat

    product_rows = {}
    for info in used:
        prod = _get_or_create(db, Product, {"name": info.name, "category_id": categories[info.category].id},
                              business_id=bid, slug=info.slug)
        prod.name, prod.category_id = info.name, categories[info.category].id
        product_rows[info.slug] = prod

    names = shade_names(rows, products)
    # Several rows can name the same shade; use the most complete one ("Alu Grey", not "Grey").
    best_name: dict[str, str] = {}
    for sku, name in names.items():
        if len(name) > len(best_name.get(sku[8:12], "")):
            best_name[sku[8:12]] = name
    factories, shades, variants = {}, {}, {}
    for r in rows:
        if r.factory not in factories:
            factories[r.factory] = _get_or_create(db, Factory, business_id=bid, code=r.factory)
        code = r.sku[8:12]
        shade = None
        if code != "0000":
            if code not in shades:
                shades[code] = _get_or_create(db, Shade, {"label": shade_label(code)}, business_id=bid, code=code)
            shade = shades[code]
            # Only fill an EMPTY name, so a name fixed later by the admin is never overwritten.
            if not shade.name and best_name.get(code):
                shade.name = best_name[code]
            # Reference swatch colour for RAL shades (only when empty, see data/ral_colours.py).
            if not shade.hex and shade.label.startswith("RAL ") and code in RAL_HEX:
                shade.hex = RAL_HEX[code]
            # IS shades: approximate colours chosen from the names (see data/is_colours.py).
            if not shade.hex and code in APPROX_HEX:
                shade.hex = APPROX_HEX[code][0]
        if r.sku not in variants:
            v = db.scalar(select(Variant).filter_by(sku=r.sku)) or Variant(sku=r.sku)
            v.product_id = product_rows[products[r.sku[:8]].slug].id
            v.shade_id = shade.id if shade else None
            v.item_code, v.pack_litres, v.sheet_name = r.sku[:8], int(r.sku[-3:]), _base_name(r.name)
            v.curing_agent, v.is_active = r.curing_agent, True
            db.add(v)
            variants[r.sku] = v
    db.flush()

    # Replace this business's stock with the new file's stock.
    variant_ids = select(Variant.id).join(Product).where(Product.business_id == bid)
    db.execute(delete(Stock).where(Stock.variant_id.in_(variant_ids)))
    for r in rows:
        db.add(Stock(variant_id=variants[r.sku].id, factory_id=factories[r.factory].id,
                     quantity_litres=r.litres, reserved_litres=Decimal("0"), as_of=as_of))
    db.flush()

    return {"rows": len(rows), "products": len(product_rows), "skus": len(variants),
            "shades": len(shades), "factories": len(factories), "categories": len(categories)}


# ----------------------------------------------------------------- command
def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Import the BI Paints stock Excel into the catalog.")
    parser.add_argument("file", help="path to the .xlsx stock statement")
    parser.add_argument("--sheet", help="sheet name (default: the first sheet with a PRODUCT SKU column)")
    parser.add_argument("--as-of", help="stock date as on the sheet, e.g. 2026-09-12")
    parser.add_argument("--dry-run", action="store_true", help="only check the file, save nothing")
    args = parser.parse_args(argv)

    products = load_product_map()
    rows = read_sheet(args.file, args.sheet)
    good, problems = validate(rows, products)

    print(f"Read {len(rows)} rows: {len(good)} OK, {len(rows) - len(good)} skipped.")
    if problems:
        print("\nSkipped rows (fix them in the Excel and run again):")
        for p in sorted(problems, key=lambda p: p.sr):
            print(f"  row {p.sr:>3}  {p.reason:<55} {p.name}")

    if args.dry_run:
        print("\nDry run: nothing was saved.")
        return 0

    from app.catalog.database import DATABASE_URL, SessionLocal, create_tables

    create_tables()
    with SessionLocal() as db:
        try:
            stats = load(db, good, products, args.as_of)
            db.commit()
        except Exception:
            db.rollback()
            raise
    where = DATABASE_URL.split("@")[-1]  # never print the password
    print(f"\nSaved to {where}: " + ", ".join(f"{v} {k}" for k, v in stats.items()))
    return 0


if __name__ == "__main__":
    sys.exit(main())
