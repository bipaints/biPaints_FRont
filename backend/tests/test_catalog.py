"""
Tests for the Catalog module: the Excel importer and the public product API.

Each test uses its OWN temporary SQLite database, so your real catalog.db
(and Neon) are never touched.
"""

import pytest
from fastapi.testclient import TestClient
from openpyxl import Workbook
from sqlalchemy.orm import sessionmaker

from app.catalog import importer
from app.catalog.database import create_tables, get_db, make_engine
from app.main import app

HEADER = ["SR. NO.", "ITEM CODE", "FECTORY", "PRODUCT SKU", "ITEM NAME",
          "TOTAL STOCK IN LTR", "DRUM", "CURING AGENTS", "DRUM", "CURRENT"]

GOOD_ROWS = [
    # QD Enamel: two item codes -> ONE product "BI QD Enamel" with two shades
    [1, "64807022", "B001", "648070229005020", "20LT BI QD ENAMEL JET BLACK RAL 9005", 660, 33, "NA", 0],
    [2, "64807026", "B001", "648070265005020", "20LT BI QD ENAMEL SIGNAL BLUE RAL 5005", 0, 0, "NA", 0],
    # Same SKU at two factories = one SKU, stock added up
    [3, "95801001", "B001", "958010010692020", "20LT BI THANE - SMOKE GREY IS 692", 10, 0.5, "1001 M", 0],
    [4, "95801001", "B002", "958010010692020", "20LT BI THANE - SMOKE GREY IS 692", 15, 0.75, "1001", 0],
    [5, "95801001", "B001", "958010015015020", "20LT BI THANE - SKY BLUE RAL 5015", 340, 17, "1001 M", 0],
    # Thinner: no colour (shade 0000)
    [6, "94709017", "B003", "947090170000020", "20LT BI POLYURATHANE THINNER", 640, 32, "NA", 0],
]
BAD_ROWS = [
    [7, "", "", "", "EPOXY TRAFFIC BLUE", 120, 0, "", 0],                                          # no SKU
    [8, "94709016", "B003", "947090160000020", "20LT BI EPOXY THINNER", -300, -15, "NA", 0],         # negative
    [9, "94709014", "B003", "947090140000050", "20LT BI NC THINNER", 300, 15, "NA", 0],              # 20 L vs 050
    [10, "95801001", "B00J03", "958010016093020", "20LT BI THANE AIRCRAFT GREY", 0, 0, "1001", 0],   # factory typo
    [11, "95801001", "B001", "958010019006020", "20LT BI THANE - JET BLACK RAL 9005", 80, 4, "NA", 0],  # shade 9005 vs 9006
]


def make_xlsx(path, rows):
    wb = Workbook()
    ws = wb.active
    ws.title = "Original Data"
    ws.append(["BI PAINTS — Stock Statement"])
    ws.append(HEADER)
    for r in rows:
        ws.append(r)
    ws.append(["", "", "", "", "TOTAL", 999])  # total line must be ignored
    wb.save(path)
    return path


@pytest.fixture
def session_factory(tmp_path):
    engine = make_engine(f"sqlite:///{tmp_path / 'catalog_test.db'}")
    create_tables(bind=engine)
    yield sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    engine.dispose()


def run_import(session_factory, path):
    products = importer.load_product_map()
    good, problems = importer.validate(importer.read_sheet(path), products)
    with session_factory() as db:
        stats = importer.load(db, good, products, "2026-09-12")
        db.commit()
    return good, problems, stats


@pytest.fixture
def api(session_factory, tmp_path):
    run_import(session_factory, make_xlsx(tmp_path / "stock.xlsx", GOOD_ROWS + BAD_ROWS))

    def override():
        with session_factory() as db:
            yield db

    app.dependency_overrides[get_db] = override
    yield TestClient(app)
    app.dependency_overrides.pop(get_db, None)


# ----------------------------------------------------------------- importer
def test_sku_parts():
    assert importer.shade_label("9005") == "RAL 9005"
    assert importer.shade_label("0356") == "IS 356"


def test_bad_rows_are_skipped_with_reasons(tmp_path, session_factory):
    good, problems, _ = run_import(session_factory, make_xlsx(tmp_path / "s.xlsx", GOOD_ROWS + BAD_ROWS))
    assert [r.sr for r in good] == [1, 2, 3, 4, 5, 6]
    reasons = {p.sr: p.reason for p in problems}
    assert "missing" in reasons[7]
    assert "negative" in reasons[8]
    assert "SKU ends 050" in reasons[9]
    assert "B00J03" in reasons[10]
    assert "shade 9005" in reasons[11]


def test_import_counts_and_is_safe_to_run_twice(tmp_path, session_factory):
    path = make_xlsx(tmp_path / "s.xlsx", GOOD_ROWS)
    _, _, first = run_import(session_factory, path)
    _, _, second = run_import(session_factory, path)
    assert first == second == {"rows": 6, "products": 3, "skus": 5, "shades": 4,
                               "factories": 3, "categories": 3}


def test_unknown_item_code_is_skipped(tmp_path, session_factory):
    row = [1, "12345678", "B001", "123456789005020", "20LT NEW PRODUCT", 20, 1, "NA", 0]
    good, problems, _ = run_import(session_factory, make_xlsx(tmp_path / "s.xlsx", [row]))
    assert good == [] and "bi_paints_products.csv" in problems[0].reason


# ---------------------------------------------------------------------- API
def test_categories(api):
    res = api.get("/api/v1/store/bi-paints/categories")
    assert res.status_code == 200
    assert [c["name"] for c in res.json()] == ["QD Enamel", "PU Thane", "Thinner"]
    assert all(c["product_count"] == 1 for c in res.json())


def test_product_list_and_filters(api):
    all_products = api.get("/api/v1/store/bi-paints/products").json()
    assert [p["name"] for p in all_products] == ["BI QD Enamel", "BI PU Thane", "BI Polyurethane Thinner"]
    qd = all_products[0]
    assert qd["shade_count"] == 2 and qd["pack_sizes"] == [20] and qd["in_stock"] is True

    assert len(api.get("/api/v1/store/bi-paints/products?category=thinner").json()) == 1
    found = api.get("/api/v1/store/bi-paints/products?q=signal blue").json()
    assert [p["slug"] for p in found] == ["bi-qd-enamel"]


def test_product_detail(api):
    res = api.get("/api/v1/store/bi-paints/products/bi-qd-enamel")
    assert res.status_code == 200
    variants = {v["sku"]: v for v in res.json()["variants"]}
    assert variants["648070229005020"]["shade"] == {"code": "9005", "label": "RAL 9005", "name": "Jet Black", "hex": "#0A0A0D"}
    assert variants["648070229005020"]["in_stock"] is True
    assert variants["648070265005020"]["in_stock"] is False  # 0 litres
    # public API never shows exact litres or factories
    assert "quantity_litres" not in res.text and "B001" not in res.text


def test_stock_from_two_factories_is_added_up(api):
    thane = api.get("/api/v1/store/bi-paints/products/bi-pu-thane").json()
    smoke = next(v for v in thane["variants"] if v["sku"] == "958010010692020")
    assert smoke["in_stock"] is True  # 10 + 15 = 25 L >= one 20 L pack
    assert thane["two_pack"] is True


def test_thinner_has_no_shade(api):
    thinner = api.get("/api/v1/store/bi-paints/products/bi-polyurethane-thinner").json()
    assert thinner["variants"][0]["shade"] is None and thinner["shade_count"] == 0


def test_unknown_business_and_product_give_404(api):
    assert api.get("/api/v1/store/bi-cars/products").status_code == 404
    assert api.get("/api/v1/store/bi-paints/products/nope").status_code == 404


# ------------------------------------------------------- order requests
def order(**changes):
    body = {
        "name": "Ramesh Patel", "phone": "98765 43210", "email": "ramesh@example.com",
        "company": "Patel Fabricators", "gstin": "24abcde1234f1z5",
        "address_line1": "Plot 12, GIDC Industrial Estate", "address_line2": "", "landmark": "Near water tank",
        "city": "Surat", "state": "Gujarat", "pincode": "394230", "notes": "Before 10 Jan",
        "items": [{"sku": "648070229005020", "quantity": 5}, {"sku": "947090170000020", "quantity": 2}],
        "website": "",
    }
    body.update(changes)
    return body


QUOTES = "/api/v1/store/bi-paints/quote-requests"


def test_order_request_is_saved_and_emailed(api, session_factory, monkeypatch):
    from app.catalog import quotes
    from app.catalog.models import QuoteRequest

    sent = []
    monkeypatch.setattr(quotes, "send_email", lambda email, settings=None: sent.append(email))

    res = api.post(QUOTES, json=order())
    assert res.status_code == 201, res.text
    ref = res.json()["reference"]
    assert ref.startswith("BIP-")

    with session_factory() as db:
        q = db.query(QuoteRequest).one()
        assert (q.reference, q.phone, q.gstin, q.address_line2) == (ref, "+919876543210", "24ABCDE1234F1Z5", None)
        assert [(i.product_name, i.shade, i.quantity) for i in q.items] == [
            ("BI QD Enamel", "Jet Black (RAL 9005)", 5), ("BI Polyurethane Thinner", None, 2)]

    team = sent[0]
    assert ref in team.subject and "Surat, Gujarat - 394230" in team.text and team.reply_to == "ramesh@example.com"


def test_order_request_saved_even_if_email_fails(api, session_factory, monkeypatch):
    from app.catalog import quotes
    from app.catalog.models import QuoteRequest

    def broken(email, settings=None):
        raise RuntimeError("mail server down")

    monkeypatch.setattr(quotes, "send_email", broken)
    assert api.post(QUOTES, json=order()).status_code == 201
    with session_factory() as db:
        assert db.query(QuoteRequest).count() == 1


@pytest.mark.parametrize("field,value", [
    ("phone", "12345"), ("pincode", "012345"), ("pincode", "39423"), ("state", "Gujrat"),
    ("gstin", "24ABCDE1234"), ("city", "S"), ("address_line1", "abc"), ("items", []),
    ("items", [{"sku": "648070229005020", "quantity": 0}]),
])
def test_order_request_validation(api, field, value):
    res = api.post(QUOTES, json=order(**{field: value}))
    assert res.status_code == 422
    assert field in {e["field"] for e in res.json()["errors"]} or field == "items"


def test_order_request_unknown_sku_is_rejected(api):
    res = api.post(QUOTES, json=order(items=[{"sku": "111111111111111", "quantity": 1}]))
    assert res.status_code == 409
    assert res.json()["detail"]["skus"] == ["111111111111111"]


def test_order_request_honeypot_saves_nothing(api, session_factory):
    from app.catalog.models import QuoteRequest

    assert api.post(QUOTES, json=order(website="http://spam")).status_code == 201
    with session_factory() as db:
        assert db.query(QuoteRequest).count() == 0


# ------------------------------------------------------- shade enquiries
SHADE_URL = "/api/v1/store/bi-paints/shade-enquiries"


def shade_body(**changes):
    body = {"name": "Priya Shah", "phone": "+91 98765-43210", "city": "Surat", "message": "2BHK interior",
            "shade_code": "PH-BL-02", "shade_name": "Calm Lake", "shade_hex": "#5b8db8",
            "finish": "Satin", "pack_litres": 4, "website": ""}
    body.update(changes)
    return body


def test_shade_enquiry_saved_and_emailed(api, session_factory, monkeypatch):
    from app.catalog import shade_enquiries
    from app.catalog.models import ShadeEnquiry

    sent = []
    monkeypatch.setattr(shade_enquiries, "send_email", lambda email, settings=None: sent.append(email))
    res = api.post(SHADE_URL, json=shade_body())
    assert res.status_code == 201, res.text
    ref = res.json()["reference"]
    assert ref.startswith("BIS-")
    with session_factory() as db:
        e = db.query(ShadeEnquiry).one()
        assert (e.phone, e.shade_hex, e.finish, e.pack_litres) == ("+919876543210", "#5B8DB8", "Satin", 4)
    assert ref in sent[0].subject and "Calm Lake" in sent[0].text


def test_shade_enquiry_saved_even_if_email_fails(api, session_factory, monkeypatch):
    from app.catalog import shade_enquiries
    from app.catalog.models import ShadeEnquiry

    def broken(email, settings=None):
        raise RuntimeError("down")

    monkeypatch.setattr(shade_enquiries, "send_email", broken)
    assert api.post(SHADE_URL, json=shade_body()).status_code == 201
    with session_factory() as db:
        assert db.query(ShadeEnquiry).count() == 1


@pytest.mark.parametrize("field,value", [
    ("phone", "12345"), ("city", "1"), ("finish", "Shiny"), ("pack_litres", 5),
    ("shade_hex", "blue"), ("name", "A"), ("shade_code", "<script>"),
])
def test_shade_enquiry_validation(api, field, value):
    res = api.post(SHADE_URL, json=shade_body(**{field: value}))
    assert res.status_code == 422
    assert field in {e["field"] for e in res.json()["errors"]}


def test_shade_enquiry_honeypot(api, session_factory):
    from app.catalog.models import ShadeEnquiry

    assert api.post(SHADE_URL, json=shade_body(website="spam")).status_code == 201
    with session_factory() as db:
        assert db.query(ShadeEnquiry).count() == 0


def test_is_shades_get_approximate_colour(api):
    thane = api.get("/api/v1/store/bi-paints/products/bi-pu-thane").json()
    smoke = next(v for v in thane["variants"] if v["sku"] == "958010010692020")
    assert smoke["shade"]["label"] == "IS 692" and smoke["shade"]["hex"] == "#8C8F87"


# ================================================== colour visualiser matching
MATCH = "/api/shades/match"


def set_colour_settings(session_factory, **values):
    from app.catalog.models import CatalogSetting
    with session_factory() as db:
        for k, v in values.items():
            db.add(CatalogSetting(business_id=1, key=f"colour.{k}", value=str(v).lower() if isinstance(v, bool) else str(v)))
        db.commit()


def test_match_exact_by_code(api):
    d = api.get(MATCH, params={"code": "ral 9005"}).json()
    assert d["match_type"] == "exact" and d["exact"]["shade"]["label"] == "RAL 9005"
    offer = d["exact"]["offers"][0]
    assert offer["product"]["name"] == "BI QD Enamel"
    assert offer["variants"][0]["price_paise"] is None  # no price in the data -> never invented


def test_match_exact_by_hex(api):
    d = api.get(MATCH, params={"hex": "2874b2"}).json()
    assert d["match_type"] == "exact" and d["exact"]["shade"]["label"] == "RAL 5015"


def test_match_close_is_never_called_exact(api):
    d = api.get(MATCH, params={"hex": "#2E79B4"}).json()
    assert d["match_type"] == "close" and d["exact"] is None
    first = d["suggestions"][0]
    assert first["shade"]["label"] == "RAL 5015" and 1 < first["delta_e"] <= 5
    assert [s["delta_e"] for s in d["suggestions"]] == sorted(s["delta_e"] for s in d["suggestions"])


def test_match_none_for_far_colour(api):
    d = api.get(MATCH, params={"hex": "#FF00CC"}).json()
    assert d["match_type"] == "none" and d["suggestions"] == [] and d["closest"]["delta_e"] > 5


def test_match_unavailable_pack_shows_same_shade_first(api):
    d = api.get(MATCH, params={"code": "RAL 9005", "pack": 25}).json()  # only sold in 20 L
    assert d["match_type"] == "unavailable"
    assert d["same_shade_alternatives"][0]["variants"][0]["pack_litres"] == 20


def test_match_out_of_stock_when_stock_is_required(api, session_factory):
    set_colour_settings(session_factory, require_stock=True)
    d = api.get(MATCH, params={"code": "RAL 5005"}).json()  # 0 litres in the test sheet
    assert d["match_type"] == "unavailable" and d["exact"]["shade"]["label"] == "RAL 5005"
    in_stock = api.get(MATCH, params={"code": "RAL 9005"}).json()
    assert in_stock["match_type"] == "exact" and in_stock["exact"]["offers"][0]["variants"][0]["in_stock"] is True


def test_match_without_stock_rule_ignores_stock(api):
    assert api.get(MATCH, params={"code": "RAL 5005"}).json()["match_type"] == "exact"


def test_unrecorded_finish_is_flagged_not_hidden(api):
    d = api.get(MATCH, params={"code": "RAL 9005", "finish": "Gloss"}).json()
    assert d["match_type"] == "exact" and d["attributes_unconfirmed"] is True


def test_admin_limits_change_the_result(api, session_factory):
    set_colour_settings(session_factory, exact_max=3, close_max=6)
    assert api.get(MATCH, params={"hex": "#2E79B4"}).json()["match_type"] == "exact"


def test_match_rejects_bad_input(api):
    assert api.get(MATCH, params={"hex": "blue"}).status_code == 422
    assert api.get(MATCH).status_code == 422


def test_shades_list_is_real_data(api):
    labels = {s["label"] for s in api.get("/api/shades").json()}
    assert labels == {"RAL 9005", "RAL 5005", "IS 692", "RAL 5015"}


# ---------------------------------------------------------- colour enquiries
ENQ = "/api/colour-enquiries"


def colour_enquiry(**changes):
    body = {"submission_id": "test-0001-abcdef", "hex": "#ff00cc", "search_text": "hot pink", "room": "bedroom",
            "surface": "interior", "finish": "Satin", "pack_litres": 20, "match_type": "none",
            "name": "Asha Mehta", "phone": "98765 43210", "city": "Surat", "email": "", "quantity": "900 sq ft",
            "message": "For a bedroom", "website": ""}
    body.update(changes)
    return body


def test_colour_enquiry_saved_with_server_side_closest_shade(api, session_factory, monkeypatch):
    from app.catalog import colour_match
    from app.catalog.models import ColourEnquiry

    sent = []
    monkeypatch.setattr(colour_match, "send_email", lambda email, settings=None: sent.append(email))
    res = api.post(ENQ, json=colour_enquiry(hex="#2E79B4"))
    assert res.status_code == 201 and res.json()["reference"].startswith("BIC-")
    with session_factory() as db:
        e = db.query(ColourEnquiry).one()
        assert (e.hex, e.phone, e.closest_shade_code, e.email) == ("#2E79B4", "+919876543210", "RAL 5015", None)
        assert 1 < float(e.delta_e) < 5
    assert sent and e.reference in sent[0].subject


def test_colour_enquiry_saved_even_if_email_fails(api, session_factory, monkeypatch):
    from app.catalog import colour_match
    from app.catalog.models import ColourEnquiry

    def broken(email, settings=None):
        raise RuntimeError("mail server down")

    monkeypatch.setattr(colour_match, "send_email", broken)
    assert api.post(ENQ, json=colour_enquiry()).status_code == 201
    with session_factory() as db:
        assert db.query(ColourEnquiry).count() == 1


def test_colour_enquiry_double_submit_is_one_enquiry(api, session_factory):
    from app.catalog.models import ColourEnquiry

    a = api.post(ENQ, json=colour_enquiry()).json()["reference"]
    b = api.post(ENQ, json=colour_enquiry()).json()["reference"]
    assert a == b
    with session_factory() as db:
        assert db.query(ColourEnquiry).count() == 1


@pytest.mark.parametrize("field,value", [("phone", "12345"), ("city", "9"), ("hex", "pink"), ("name", "A"),
                                         ("email", "not-an-email"), ("submission_id", "x")])
def test_colour_enquiry_validation(api, field, value):
    res = api.post(ENQ, json=colour_enquiry(**{field: value}))
    assert res.status_code == 422 and field in {e["field"] for e in res.json()["errors"]}


def test_colour_enquiry_honeypot(api, session_factory):
    from app.catalog.models import ColourEnquiry

    assert api.post(ENQ, json=colour_enquiry(website="spam")).status_code == 201
    with session_factory() as db:
        assert db.query(ColourEnquiry).count() == 0


def test_colour_admin_needs_login(api):
    assert api.get("/api/admin/colour-enquiries").status_code == 401
    assert api.get("/api/admin/colour-enquiries/report").status_code == 401
    assert api.put("/api/admin/settings/colour-match", json={"exact_max": 1, "close_max": 5, "require_stock": False}).status_code == 401
