import { useEffect, useState } from "react";
import { Loader2, LocateFixed, MapPin } from "lucide-react";
import { Input } from "@/components/ui/input";
import { searchLocations, type SearchSuggestion } from "@/lib/taxi-map";

type LocationSearchInputProps = {
  active?: boolean;
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  onFocus: () => void;
  onSelectSuggestion: (suggestion: SearchSuggestion) => void;
};

export function LocationSearchInput({
  active = false,
  label,
  onChange,
  onFocus,
  onSelectSuggestion,
  placeholder,
  value,
}: LocationSearchInputProps) {
  const [isFocused, setIsFocused] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isFocused) {
      return;
    }

    const query = value.trim();
    if (query.length < 3) {
      setSuggestions([]);
      setErrorMessage(null);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        setIsLoading(true);
        setErrorMessage(null);
        const nextSuggestions = await searchLocations(query);
        if (!cancelled) {
          setSuggestions(nextSuggestions);
        }
      } catch (error) {
        if (!cancelled) {
          setSuggestions([]);
          setErrorMessage(error instanceof Error ? error.message : "Unable to search locations");
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isFocused, value]);

  return (
    <div className="relative">
      <label className={`block rounded-3xl border p-3 shadow-sm transition ${active ? "border-orange-400 bg-orange-50/80 dark:border-amber-400 dark:bg-amber-500/10" : "border-slate-200 bg-white/90 dark:border-slate-800 dark:bg-slate-950/70"}`}>
        <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
          <LocateFixed className="h-3.5 w-3.5" />
          {label}
        </div>
        <div className="flex items-center gap-2">
          <MapPin className={`h-4 w-4 ${active ? "text-orange-500 dark:text-amber-300" : "text-slate-400"}`} />
          <Input
            className="h-auto border-0 bg-transparent px-0 text-sm shadow-none focus-visible:ring-0"
            onBlur={() => {
              window.setTimeout(() => {
                setIsFocused(false);
              }, 120);
            }}
            onChange={(event) => onChange(event.target.value)}
            onFocus={() => {
              onFocus();
              setIsFocused(true);
            }}
            placeholder={placeholder}
            value={value}
          />
          {isLoading ? <Loader2 className="h-4 w-4 animate-spin text-slate-400" /> : null}
        </div>
      </label>

      {isFocused && (suggestions.length > 0 || errorMessage) ? (
        <div className="absolute inset-x-0 top-[calc(100%+0.5rem)] z-50 rounded-3xl border border-slate-200 bg-white p-2 shadow-2xl dark:border-slate-800 dark:bg-slate-950">
          {errorMessage ? (
            <p className="px-3 py-2 text-sm text-rose-500">{errorMessage}</p>
          ) : null}
          {suggestions.map((suggestion) => (
            <button
              key={suggestion.id}
              className="flex w-full items-start gap-3 rounded-2xl px-3 py-2 text-left transition hover:bg-slate-100 dark:hover:bg-slate-900"
              onMouseDown={(event) => {
                event.preventDefault();
                onSelectSuggestion(suggestion);
                setSuggestions([]);
                setIsFocused(false);
              }}
              type="button"
            >
              <span className="mt-0.5 rounded-full bg-orange-100 p-2 text-orange-600 dark:bg-amber-500/15 dark:text-amber-300">
                <MapPin className="h-3.5 w-3.5" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-slate-900 dark:text-slate-50">{suggestion.name}</span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">{suggestion.address}</span>
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}