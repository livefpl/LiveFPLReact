import { useState, useEffect, useRef, useCallback } from 'react';
import { getStoredManagerId } from '@/services/prices-my-team';
import { useLanguage } from '@/contexts/LanguageContext';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Loader2 } from 'lucide-react';

interface ChangeIdModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (managerId: number) => Promise<void>;
  onNameChange?: (name: string | null) => void;
  currentId?: number | null;
  currentName?: string;
  originalName?: string;
  /** Which input to focus when the modal opens: 'id' for Change ID/Name, 'name' for pencil next to name */
  initialFocus?: 'id' | 'name';
}

function resolveDefaultId(currentId?: number | null): string {
  if (currentId != null && currentId > 0) return String(currentId);
  const stored = getStoredManagerId();
  return stored != null && stored > 0 ? String(stored) : '';
}

export function ChangeIdModal({ 
  open, 
  onOpenChange, 
  onSubmit, 
  onNameChange,
  currentId, 
  currentName,
  originalName,
  initialFocus = 'id',
}: ChangeIdModalProps) {
  const { t } = useLanguage();
  const idInputRef = useRef<HTMLInputElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const [idValue, setIdValue] = useState(() => resolveDefaultId(currentId));
  const [nameValue, setNameValue] = useState(currentName || '');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reset form when modal opens — prefer currentId, else saved localStorage ID
  useEffect(() => {
    if (open) {
      setIdValue(resolveDefaultId(currentId));
      setNameValue(currentName || '');
      setError(null);
    }
  }, [open, currentId, currentName]);

  const handleOpenAutoFocus = useCallback(
    (e: Event) => {
      if (initialFocus === 'name') {
        e.preventDefault();
        nameInputRef.current?.focus();
      }
      // when initialFocus === 'id', let Radix do its default (focus first focusable = ID input)
    },
    [initialFocus],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    
    const id = parseInt(idValue.trim(), 10);
    if (isNaN(id) || id <= 0) {
      setError('Please enter a valid FPL ID');
      return;
    }

    setIsLoading(true);
    try {
      const isNewId = id !== currentId;
      
      if (isNewId) {
        // Loading a new manager - don't carry over name, just load fresh
        await onSubmit(id);
        // Clear any name override for the new ID (will use their default name)
        // onNameChange is for the CURRENT manager, not the new one
      } else {
        // Same ID - handle name change for current manager
        if (onNameChange) {
          const trimmedName = nameValue.trim();
          if (!trimmedName || trimmedName === originalName) {
            onNameChange(null); // Clear override
          } else {
            onNameChange(trimmedName);
          }
        }
      }
      
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load manager data');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-md max-h-[90dvh] overflow-y-auto"
        onOpenAutoFocus={handleOpenAutoFocus}
      >
        <DialogHeader>
          <DialogTitle>Change FPL ID / Name</DialogTitle>
          <DialogDescription>
            Enter a new FPL ID or customize your display name.
          </DialogDescription>
        </DialogHeader>
        
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="fpl-id">FPL ID</Label>
            <Input
              ref={idInputRef}
              id="fpl-id"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              placeholder="e.g. 114740"
              value={idValue}
              onChange={(e) => {
                setIdValue(e.target.value);
                setError(null);
              }}
              disabled={isLoading}
            />
            <p className="text-xs text-muted-foreground">
              Find your ID in the URL when viewing your team on the official FPL site.
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="display-name">Display Name (optional)</Label>
            <Input
              ref={nameInputRef}
              id="display-name"
              type="text"
              placeholder={originalName || 'Custom display name'}
              value={nameValue}
              onChange={(e) => setNameValue(e.target.value)}
              disabled={isLoading}
            />
            <p className="text-xs text-muted-foreground">
              Leave blank to use your FPL team name{originalName ? ` ("${originalName}")` : ''}.
            </p>
          </div>

          {error && (
            <p className="text-sm text-destructive">{error}</p>
          )}
          
          <DialogFooter className="gap-2 sm:gap-0">
            <Button 
              type="button" 
              variant="outline" 
              onClick={() => onOpenChange(false)}
              disabled={isLoading}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isLoading || !idValue.trim()}>
              {isLoading && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
