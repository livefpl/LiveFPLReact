import { useState } from 'react';
import { ChevronDown, ChevronRight, Bug, Copy, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';

interface RawDCTDisplayProps {
  dct: object | null;
  managerId?: number;
  managerName?: string;
}

export function RawDCTDisplay({ dct, managerId, managerName }: RawDCTDisplayProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!dct) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(dct, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  };

  const dctKeys = Object.keys(dct);
  const jsonPreview = JSON.stringify(dct, null, 2);
  const lineCount = jsonPreview.split('\n').length;

  return (
    <div className="bg-muted/30 border border-dashed border-primary/30 rounded-lg overflow-hidden">
      <Collapsible open={isOpen} onOpenChange={setIsOpen}>
        <CollapsibleTrigger asChild>
          <button className="w-full flex items-center justify-between p-3 hover:bg-muted/50 transition-colors text-left">
            <div className="flex items-center gap-2">
              <Bug className="h-4 w-4 text-primary" />
              <span className="text-sm font-medium">
                Raw API Response (DCT)
              </span>
              {managerId && (
                <span className="text-xs bg-primary/10 text-primary px-2 py-0.5 rounded-full">
                  ID: {managerId}
                </span>
              )}
              {managerName && (
                <span className="text-xs text-muted-foreground">
                  — {managerName}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">
                {dctKeys.length} keys · {lineCount} lines
              </span>
              {isOpen ? (
                <ChevronDown className="h-4 w-4 text-muted-foreground" />
              ) : (
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              )}
            </div>
          </button>
        </CollapsibleTrigger>
        
        <CollapsibleContent>
          <div className="border-t border-border">
            {/* Quick stats bar */}
            <div className="flex flex-wrap gap-2 p-3 bg-muted/20 border-b border-border text-xs">
              {dctKeys.slice(0, 10).map(key => (
                <span 
                  key={key} 
                  className="px-2 py-1 bg-background rounded border border-border"
                >
                  {key}
                </span>
              ))}
              {dctKeys.length > 10 && (
                <span className="px-2 py-1 text-muted-foreground">
                  +{dctKeys.length - 10} more
                </span>
              )}
            </div>
            
            {/* JSON display */}
            <div className="relative">
              <Button
                variant="ghost"
                size="sm"
                onClick={handleCopy}
                className="absolute top-2 right-2 h-8 gap-1"
              >
                {copied ? (
                  <>
                    <Check className="h-3 w-3" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copy
                  </>
                )}
              </Button>
              <pre className="p-4 text-xs font-mono overflow-x-auto max-h-96 overflow-y-auto bg-background/50">
                {jsonPreview}
              </pre>
            </div>
          </div>
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
}
