 import { createContext, useContext, useState, ReactNode } from 'react';
 
 interface RankToggleContextType {
   showPreSubs: boolean;
   setShowPreSubs: (value: boolean) => void;
 }
 
 const RankToggleContext = createContext<RankToggleContextType | undefined>(undefined);
 
 export function RankToggleProvider({ children }: { children: ReactNode }) {
   const [showPreSubs, setShowPreSubs] = useState(false);
   
   return (
     <RankToggleContext.Provider value={{ showPreSubs, setShowPreSubs }}>
       {children}
     </RankToggleContext.Provider>
   );
 }
 
 export function useRankToggle() {
   const context = useContext(RankToggleContext);
   if (!context) {
     throw new Error('useRankToggle must be used within a RankToggleProvider');
   }
   return context;
 }
 
 // Reusable toggle component
 import { cn } from '@/lib/utils';
 import { useLanguage } from '@/contexts/LanguageContext';
 
 export function PrePostSubsToggle({ className, variant = 'descriptive' }: { className?: string; variant?: 'short' | 'descriptive' }) {
   const { showPreSubs, setShowPreSubs } = useRankToggle();
   const { t } = useLanguage();
   const preKey = variant === 'short' ? 'toggle.preShort' : 'toggle.pre';
   const postKey = variant === 'short' ? 'toggle.postShort' : 'toggle.post';
   
   return (
     <div className={cn("inline-flex rounded-lg border border-border bg-muted/30 p-0.5 text-xs", className)}>
       <button
         onClick={() => setShowPreSubs(false)}
         className={cn(
           "px-2 py-0.5 rounded-md transition-colors",
           !showPreSubs ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
         )}
       >
         {t(postKey)}
       </button>
       <button
         onClick={() => setShowPreSubs(true)}
         className={cn(
           "px-2 py-0.5 rounded-md transition-colors",
           showPreSubs ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
         )}
       >
         {t(preKey)}
       </button>
     </div>
   );
 }