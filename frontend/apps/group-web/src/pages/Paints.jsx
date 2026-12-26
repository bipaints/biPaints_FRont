/**
 * Paints.jsx — the BI Paints shop.
 *
 *   /products/paints             Shade Studio (studio/PaintsLanding.tsx)
 *   /products/paints/shop        hero + industrial product list (ProductCatalog)
 *   /products/paints/{slug}      product page
 *   /products/paints/cart        cart
 *   /products/paints/checkout    delivery details + send order request
 *
 * App.tsx sends every /products/paints/... address here; this file picks the
 * page from the address bar (src/components/paints/shop/navigation.ts).
 *
 * If the catalogue is not available on the server yet, the shop list shows
 * the old "coming soon" section instead.
 */

import React from 'react';
import UnderDevelopment from '../components/UnderDevelopment';
import ProductCatalog from '../components/paints/ProductCatalog';
import PaintsLanding from '../components/paints/studio/PaintsLanding';
import ProductPage from '../components/paints/shop/ProductPage';
import CartPage from '../components/paints/shop/CartPage';
import CheckoutPage from '../components/paints/shop/CheckoutPage';
import FloatingCart from '../components/paints/shop/FloatingCart';
import { parseShopPath, useShopPath } from '../components/paints/shop/navigation';
import { useLanguage } from '../context/LanguageContext';

export default function Paints() {
  const { t } = useLanguage();
  const page = t('skeleton.pages.paints');
  const view = parseShopPath(useShopPath());

  // The site header is the only navbar; the cart floats bottom-right on every store page.
  const cart = view.page === 'cart' || view.page === 'checkout' ? null : <FloatingCart raised={view.page === 'product'} />;
  if (view.page === 'studio') return <>{cart}<PaintsLanding /></>;
  if (view.page === 'product') return <>{cart}<ProductPage key={view.slug} slug={view.slug} /></>;
  if (view.page === 'cart') return <CartPage />;
  if (view.page === 'checkout') return <CheckoutPage />;

  return (
    <>
    {cart}
    <UnderDevelopment
      pageTitle={page.pageTitle}
      eyebrow={page.eyebrow}
      title={page.title}
      description={page.description}
      sections={page.sections}
      image="/business-protective.jpg"
      compactHero // same shorter hero as the other business pages
      content={(comingSoon) => <ProductCatalog fallback={comingSoon} />}
    />
    </>
  );
}
