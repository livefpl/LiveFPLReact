import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";
import Prices2 from "./pages/Prices2";
import Games from "./pages/Games";
import Planner2 from "./pages/Planner2";
import { Ramp } from "@/components/ads/Ramp";
import { PlayerMagnifyProvider } from "@/contexts/PlayerMagnifyContext";
import { LanguageProvider } from "@/contexts/LanguageContext";

const queryClient = new QueryClient();

const PUB_ID = '1025271';
const WEBSITE_ID = '74959';

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <LanguageProvider>
          <PlayerMagnifyProvider>
            <Ramp PUB_ID={PUB_ID} WEBSITE_ID={WEBSITE_ID} />
            <Routes>
              <Route path="/" element={<Index />} />
              <Route path="/prices" element={<Prices2 />} />
              <Route path="/prices2" element={<Prices2 />} />
              <Route path="/prices2.html" element={<Prices2 />} />
              <Route path="/games" element={<Games />} />
              <Route path="/games.html" element={<Games />} />
              <Route path="/games2.html" element={<Games />} />
              <Route path="/plan" element={<Planner2 />} />
              <Route path="/planner" element={<Planner2 />} />
              <Route path="/planner2" element={<Planner2 />} />
              <Route path="/planner2.html" element={<Planner2 />} />
              <Route path="/:id" element={<Index />} />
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
