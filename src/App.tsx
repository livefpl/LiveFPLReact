import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { useEffect } from "react";
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";
import Prices2 from "./pages/Prices2";
import Games from "./pages/Games";
import Planner2 from "./pages/Planner2";
import { Ramp } from "@/components/ads/Ramp";
import { PlayerMagnifyProvider } from "@/contexts/PlayerMagnifyContext";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { PreseasonGate } from "@/components/PreseasonGate";
import { isFreestarAds } from "@/lib/ad-network";
import { enableFreestarHem } from "@/lib/freestar-hem";

const queryClient = new QueryClient();

const PUB_ID = '1025271';
const WEBSITE_ID = '74959';

const RankPage = () => (
  <PreseasonGate>
    <Index />
  </PreseasonGate>
);

/** Playwire RAMP must not load on the Freestar staging rank page. */
function AdNetworkRoot() {
  if (isFreestarAds()) return <FreestarSpaTracker />;
  return <Ramp PUB_ID={PUB_ID} WEBSITE_ID={WEBSITE_ID} />;
}

function FreestarSpaTracker() {
  const location = useLocation();
  useEffect(() => {
    enableFreestarHem();
    window.freestar?.queue?.push(() => {
      window.freestar?.trackPageview?.();
    });
  }, [location.pathname, location.search]);
  return null;
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <LanguageProvider>
          <PlayerMagnifyProvider>
            <AdNetworkRoot />
            <Routes>
              <Route path="/" element={<RankPage />} />
              <Route path="/rank_fs" element={<RankPage />} />
              <Route path="/rank_fs.html" element={<RankPage />} />
              <Route path="/prices" element={<PreseasonGate><Prices2 /></PreseasonGate>} />
              <Route path="/prices2" element={<PreseasonGate><Prices2 /></PreseasonGate>} />
              <Route path="/prices2.html" element={<PreseasonGate><Prices2 /></PreseasonGate>} />
              <Route path="/games" element={<PreseasonGate><Games /></PreseasonGate>} />
              <Route path="/games.html" element={<PreseasonGate><Games /></PreseasonGate>} />
              <Route path="/games2.html" element={<PreseasonGate><Games /></PreseasonGate>} />
              <Route path="/plan" element={<Planner2 />} />
              <Route path="/planner" element={<Planner2 />} />
              <Route path="/planner2" element={<Planner2 />} />
              <Route path="/planner2.html" element={<Planner2 />} />
              <Route path="/:id" element={<RankPage />} />
              {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
              <Route path="*" element={<NotFound />} />
            </Routes>
          </PlayerMagnifyProvider>
        </LanguageProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
