import { useEffect, useRef, useState } from "react";
import { Bell, Mic, Search, ShoppingCart, Tag, Truck, User as UserIcon } from "lucide-react";
import { Link, useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { useNotifications } from "@/hooks/use-notifications";
import { AddressPicker } from "./AddressPicker";
import { DeliveryLocationPicker } from "./DeliveryLocationPicker";
import { ProductSearchInput } from "./ProductSearchInput";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type { CartItemWithProduct, EcomCartItemWithProduct } from "@shared/schema";
import cityBellLogo from "@assets/citybells-logo_1769903304782.png";

type BrowserSpeechRecognition = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: ((event: Event) => void) | null;
  onend: ((event: Event) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onresult: ((event: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
};

type BrowserSpeechRecognitionConstructor = new () => BrowserSpeechRecognition;

declare global {
  interface Window {
    SpeechRecognition?: BrowserSpeechRecognitionConstructor;
    webkitSpeechRecognition?: BrowserSpeechRecognitionConstructor;
  }
}

interface HeaderProps {
  variant?: "default" | "commerce";
}

function useCartContext(location: string) {
  if (location.startsWith("/ecommerce")) {
    return { queryKey: "/api/ecom/cart" as const, cartPath: "/ecommerce/cart" };
  }
  if (location.startsWith("/food")) {
    return { queryKey: null, cartPath: "/food/cart" };
  }
  return { queryKey: "/api/cart" as const, cartPath: "/cart" };
}

function getUserInitials(name: string | undefined, username: string | undefined) {
  const base = (name || username || "Guest").trim();
  const words = base.split(/\s+/).filter(Boolean);
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }

  return `${words[0][0] ?? ""}${words[1][0] ?? ""}`.toUpperCase();
}

export function Header({ variant = "default" }: HeaderProps) {
  const { user } = useAuth();
  const [location, setLocation] = useLocation();
  const { queryKey, cartPath } = useCartContext(location);
  const { notifications, unreadCount, markAllAsRead, isMarkingAllAsRead } = useNotifications();
  const [searchQuery, setSearchQuery] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [voiceAnnouncement, setVoiceAnnouncement] = useState("Voice search ready.");
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const lastTranscriptRef = useRef("");

  const { data: groceryCart = [] } = useQuery<CartItemWithProduct[]>({
    queryKey: ["/api/cart"],
    enabled: !!user && queryKey === "/api/cart",
  });

  const { data: ecomCart = [] } = useQuery<EcomCartItemWithProduct[]>({
    queryKey: ["/api/ecom/cart"],
    enabled: !!user && queryKey === "/api/ecom/cart",
  });

  const cartCount = queryKey === "/api/ecom/cart"
    ? ecomCart.reduce((sum, item) => sum + (item.quantity || 0), 0)
    : queryKey === "/api/cart"
      ? groceryCart.reduce((sum, item) => sum + (item.quantity || 0), 0)
      : 0;

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const params = new URLSearchParams(window.location.search);
    setSearchQuery(params.get("q") ?? "");
  }, [location]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
    };
  }, []);

  const submitSearch = (query = searchQuery) => {
    const trimmedQuery = query.trim();
    const nextLocation = trimmedQuery
      ? `/grocery?q=${encodeURIComponent(trimmedQuery)}`
      : "/grocery";

    setSearchQuery(trimmedQuery);
    setLocation(nextLocation);
  };

  const handleSearchSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    submitSearch();
  };

  const getSpeechRecognition = () => {
    if (recognitionRef.current) {
      return recognitionRef.current;
    }

    if (typeof window === "undefined") {
      return null;
    }

    const SpeechRecognitionConstructor = window.SpeechRecognition ?? window.webkitSpeechRecognition;
    if (!SpeechRecognitionConstructor) {
      return null;
    }

    const recognition = new SpeechRecognitionConstructor();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = "en-IN";
    recognition.onstart = () => {
      lastTranscriptRef.current = "";
      setIsListening(true);
      setVoiceAnnouncement("Listening started");
    };
    recognition.onresult = (event) => {
      let transcript = "";

      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        transcript += event.results[index]?.[0]?.transcript ?? "";
      }

      const normalizedTranscript = transcript.trim();
      if (!normalizedTranscript) {
        return;
      }

      lastTranscriptRef.current = normalizedTranscript;
      setSearchQuery(normalizedTranscript);
    };
    recognition.onerror = (event) => {
      setIsListening(false);
      setVoiceAnnouncement(event.error === "not-allowed" ? "Microphone access denied" : "Voice search failed");
    };
    recognition.onend = () => {
      const transcript = lastTranscriptRef.current.trim();
      setIsListening(false);
      setVoiceAnnouncement(transcript ? "Listening stopped. Search updated." : "Listening stopped");

      if (transcript) {
        submitSearch(transcript);
      }
    };

    recognitionRef.current = recognition;
    return recognition;
  };

  const handleVoiceSearch = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      return;
    }

    const recognition = getSpeechRecognition();
    if (!recognition) {
      setVoiceAnnouncement("Voice search is not supported on this device");
      return;
    }

    recognition.start();
  };

  const profilePath = user ? "/profile" : "/auth";
  const userInitials = getUserInitials(user?.name, user?.username);

  if (variant === "commerce") {
    return (
      <header className="sticky top-0 z-50 border-b border-amber-100 bg-white/95 shadow-sm backdrop-blur safe-area-pt">
        <div className="mx-auto max-w-lg px-4 py-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <DeliveryLocationPicker />
            </div>

            <Link href={cartPath} data-testid="link-cart">
              <button
                type="button"
                className="relative inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-gray-200 bg-white text-gray-700 shadow-sm transition-colors hover:bg-gray-50"
              >
                <ShoppingCart className="h-5 w-5" />
                {cartCount > 0 && (
                  <span
                    className="absolute right-1.5 top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-white"
                    data-testid="text-cart-count"
                  >
                    {cartCount > 99 ? "99+" : cartCount}
                  </span>
                )}
              </button>
            </Link>
          </div>

          <div className="mt-3 flex items-center gap-2">
            <ProductSearchInput
              value={searchQuery}
              onValueChange={setSearchQuery}
              onSubmit={submitSearch}
              placeholder="Search for fruits, milk, snacks..."
              className="flex-1"
              inputClassName="h-12 rounded-full border-0 bg-gray-100 pl-11 pr-14 text-sm shadow-inner focus-visible:ring-2 focus-visible:ring-primary/40"
              inputTestId="input-header-search"
              trailingAdornment={(
                <button
                  type="button"
                  onClick={handleVoiceSearch}
                  className={cn(
                    "inline-flex h-10 w-10 items-center justify-center rounded-full transition-colors",
                    isListening ? "bg-red-100 text-red-600 animate-pulse" : "text-gray-500 hover:bg-white hover:text-primary",
                  )}
                  aria-label="Search using voice"
                  aria-pressed={isListening}
                  data-testid="button-voice-search"
                >
                  <Mic className="h-4 w-4" />
                </button>
              )}
            />

            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="relative inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-gray-200 bg-white text-gray-700 shadow-sm transition-colors hover:bg-gray-50"
                  aria-label="View notifications"
                  data-testid="button-notifications"
                >
                  <Bell className="h-5 w-5" />
                  {unreadCount > 0 && (
                    <span className="absolute right-1.5 top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                  )}
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" sideOffset={10} className="w-[min(24rem,calc(100vw-2rem))] rounded-3xl border-gray-200 p-0 shadow-xl">
                <div className="flex items-center justify-between border-b border-gray-100 px-4 py-4">
                  <div>
                    <p className="text-sm font-semibold text-gray-900">Notifications</p>
                    <p className="text-xs text-gray-500">Order updates, offers, and delivery alerts</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => markAllAsRead()}
                    disabled={unreadCount === 0 || isMarkingAllAsRead}
                    className="text-xs font-semibold text-primary disabled:cursor-not-allowed disabled:text-gray-300"
                    data-testid="button-mark-notifications-read"
                  >
                    {isMarkingAllAsRead ? "Updating..." : "Mark all as read"}
                  </button>
                </div>

                <div className="max-h-80 space-y-2 overflow-y-auto px-3 py-3">
                  {notifications.map((notification) => {
                    const Icon = notification.kind === "offer" ? Tag : notification.kind === "delivery" ? Truck : ShoppingCart;

                    return (
                      <div
                        key={notification.id}
                        className={cn(
                          "rounded-2xl border px-3 py-3 transition-colors",
                          notification.read ? "border-gray-100 bg-gray-50" : "border-primary/15 bg-primary/5",
                        )}
                      >
                        <div className="flex items-start gap-3">
                          <div className={cn(
                            "mt-0.5 inline-flex h-9 w-9 items-center justify-center rounded-2xl",
                            notification.read ? "bg-white text-gray-500" : "bg-white text-primary",
                          )}>
                            <Icon className="h-4 w-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-sm font-semibold text-gray-900">{notification.title}</p>
                              {!notification.read && <span className="mt-1 h-2.5 w-2.5 rounded-full bg-red-500" />}
                            </div>
                            <p className="mt-1 text-xs leading-5 text-gray-600">{notification.description}</p>
                            <p className="mt-2 text-[11px] font-medium uppercase tracking-[0.12em] text-gray-400">{notification.timestamp}</p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </PopoverContent>
            </Popover>

            <Link href={profilePath} data-testid="link-profile">
              <button
                type="button"
                className="inline-flex h-11 w-11 items-center justify-center overflow-hidden rounded-2xl border border-gray-200 bg-white text-gray-700 shadow-sm transition-colors hover:bg-gray-50"
              >
                {user ? (
                  <Avatar className="h-11 w-11">
                    <AvatarImage src={user.avatar || undefined} alt={user.name || user.username || "Profile"} />
                    <AvatarFallback className="bg-gradient-to-br from-amber-100 via-orange-100 to-emerald-100 text-xs font-semibold text-gray-700">
                      {userInitials}
                    </AvatarFallback>
                  </Avatar>
                ) : (
                  <UserIcon className="h-5 w-5" />
                )}
              </button>
            </Link>
          </div>

          <div className="mt-2 flex min-h-7 items-center justify-between gap-2">
            <div
              className={cn(
                "inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium",
                isListening ? "bg-red-50 text-red-600" : "bg-gray-100 text-gray-500",
              )}
              data-testid="text-voice-status"
            >
              <span className={cn("h-2 w-2 rounded-full", isListening ? "bg-red-500 animate-pulse" : "bg-gray-300")} />
              {isListening ? "Listening..." : "Voice search ready"}
            </div>

            <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.12em] text-gray-400">
              <img src={cityBellLogo} alt="City Bell" className="h-5 w-auto" />
              Quick delivery
            </div>
          </div>

          <span className="sr-only" aria-live="polite">{voiceAnnouncement}</span>
        </div>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-50 bg-white border-b border-gray-100 shadow-sm safe-area-pt">
      <div className="flex items-center justify-between px-4 py-2">
        <Link href="/" data-testid="link-home">
          <div className="flex items-center gap-2">
            <img 
              src={cityBellLogo} 
              alt="City Bell" 
              className="h-10 w-auto"
              data-testid="img-logo"
            />
            <span className="font-bold text-lg text-red-600 hidden sm:block">CITY BELL</span>
          </div>
        </Link>
        
        <AddressPicker />

        <Link href={cartPath} data-testid="link-cart">
          <div className="relative p-2">
            <ShoppingCart className="h-6 w-6 text-gray-700" />
            {cartCount > 0 && (
              <span 
                className="absolute -top-1 -right-1 bg-primary text-white text-xs font-bold rounded-full h-5 w-5 flex items-center justify-center"
                data-testid="text-cart-count"
              >
                {cartCount}
              </span>
            )}
          </div>
        </Link>
      </div>
    </header>
  );
}
