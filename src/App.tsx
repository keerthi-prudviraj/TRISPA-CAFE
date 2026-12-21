import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CafeProvider } from './context/CafeContext.tsx';
import { ErrorBoundary, ToastStack } from './components/SystemUi.tsx';
import { Navbar } from './components/Navbar.tsx';
import { Footer } from './components/Footer.tsx';
import { CartDrawer } from './components/CartDrawer.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { MenuPage } from './pages/MenuPage.tsx';
import { OffersPage } from './pages/OffersPage.tsx';
import { BranchesPage, ContactPage, LegalPage, StoryPage } from './pages/StoryBranchesPages.tsx';
import { AccountPage, OrderTrackingPage } from './pages/AccountPage.tsx';
import { OwnerPortal } from './pages/OwnerPortal.tsx';
import { AdminPortal } from './pages/AdminPortal.tsx';
import { KitchenPortal } from './pages/KitchenPortal.tsx';
import { WaiterPortal } from './pages/WaiterPortal.tsx';
import { CashierPortal } from './pages/CashierPortal.tsx';
import { RoleLoginPage } from './pages/RoleLoginPage.tsx';

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
});

function StorefrontLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col bg-[#F7F0E3] text-[#30221B]">
      <Navbar />
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <CafeProvider>
          <BrowserRouter>
            <Routes>
              {/* Customer Storefront */}
              <Route path="/" element={<StorefrontLayout><HomePage /></StorefrontLayout>} />
              <Route path="/menu" element={<StorefrontLayout><MenuPage /></StorefrontLayout>} />
              <Route path="/offers" element={<StorefrontLayout><OffersPage /></StorefrontLayout>} />
              <Route path="/story" element={<StorefrontLayout><StoryPage /></StorefrontLayout>} />
              <Route path="/branches" element={<StorefrontLayout><BranchesPage /></StorefrontLayout>} />
              <Route path="/contact" element={<StorefrontLayout><ContactPage /></StorefrontLayout>} />
              <Route path="/account" element={<StorefrontLayout><AccountPage /></StorefrontLayout>} />
              <Route path="/track/:orderId" element={<StorefrontLayout><OrderTrackingPage /></StorefrontLayout>} />
              <Route path="/legal/privacy" element={<StorefrontLayout><LegalPage type="privacy" /></StorefrontLayout>} />
              <Route path="/legal/terms" element={<StorefrontLayout><LegalPage type="terms" /></StorefrontLayout>} />
              <Route path="/legal/refund" element={<StorefrontLayout><LegalPage type="refund" /></StorefrontLayout>} />

              {/* Dedicated Login Portals */}
              <Route path="/login/:role" element={<RoleLoginPage />} />
              <Route path="/login" element={<RoleLoginPage />} />

              {/* Authenticated Staff & Management Portals */}
              <Route path="/owner" element={<OwnerPortal />} />
              <Route path="/admin" element={<AdminPortal />} />
              <Route path="/kitchen" element={<KitchenPortal />} />
              <Route path="/waiter" element={<WaiterPortal />} />
              <Route path="/cashier" element={<CashierPortal />} />

              {/* Fallback */}
              <Route path="*" element={<StorefrontLayout><HomePage /></StorefrontLayout>} />
            </Routes>
            <CartDrawer />
            <ToastStack />
          </BrowserRouter>
        </CafeProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
