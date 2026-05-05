import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import { ArrowLeft, CalendarDays, CheckCircle2, Sparkles } from "lucide-react";
import { BottomNav } from "@/components/BottomNav";
import { MealSubscriptionPlanCard } from "@/components/food/MealSubscriptionPlanCard";
import { Card, CardContent } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import {
  mealSubscriptionPlans,
  mealSubscriptionSections,
  type MealSubscriptionPlan,
} from "@/data/meal-subscription-plans";

export default function MealSubscriptionPage() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [selectedPlanId, setSelectedPlanId] = useState<string>(mealSubscriptionPlans[0]?.id ?? "");
  const [confirmedPlanId, setConfirmedPlanId] = useState<string | null>(null);

  const confirmedPlan = useMemo(
    () => mealSubscriptionPlans.find((plan) => plan.id === confirmedPlanId) ?? null,
    [confirmedPlanId],
  );

  const handleSubscribe = (plan: MealSubscriptionPlan) => {
    setSelectedPlanId(plan.id);
    setConfirmedPlanId(plan.id);
    toast({
      title: "Subscription confirmed",
      description: `${plan.name} is active with flexible delivery scheduling.`,
    });
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-amber-50 via-white to-violet-50 pb-24">
      <header className="sticky top-0 z-50 border-b border-orange-100 bg-white/90 backdrop-blur-sm">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
          <button
            type="button"
            onClick={() => setLocation("/food")}
            className="rounded-full p-2 transition-transform duration-150 active:scale-95"
            data-testid="button-back-meal-subscription"
          >
            <ArrowLeft className="h-5 w-5 text-gray-700" />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-bold text-gray-900" data-testid="text-meal-subscription-title">
              Meal Subscription Plans
            </h1>
            <p className="text-xs text-gray-500">Recurring meals designed for office days, families, and custom routines.</p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-5">
        <section className="overflow-hidden rounded-[28px] bg-gradient-to-r from-slate-950 via-fuchsia-900 to-amber-500 p-6 text-white shadow-xl" data-testid="hero-meal-subscription">
          <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-[0.22em] text-white/80">
                <Sparkles className="h-3.5 w-3.5" />
                Premium recurring meals
              </div>
              <h2 className="mt-4 text-3xl font-black leading-tight sm:text-4xl">A subscription layer that feels native to your food app, not bolted on.</h2>
              <p className="mt-3 max-w-xl text-sm leading-6 text-white/80 sm:text-base">
                Choose weekly, monthly, or flexible plans with delivery windows, meal-type preferences, and scalable data structures ready for API integration.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 self-stretch md:w-[280px]">
              <Card className="border-white/15 bg-white/10 text-white shadow-none backdrop-blur-sm">
                <CardContent className="p-4">
                  <p className="text-xs uppercase tracking-[0.18em] text-white/70">Plans</p>
                  <p className="mt-2 text-3xl font-bold">3</p>
                </CardContent>
              </Card>
              <Card className="border-white/15 bg-white/10 text-white shadow-none backdrop-blur-sm">
                <CardContent className="p-4">
                  <p className="text-xs uppercase tracking-[0.18em] text-white/70">Slots</p>
                  <p className="mt-2 text-3xl font-bold">7</p>
                </CardContent>
              </Card>
            </div>
          </div>
        </section>

        {confirmedPlan && (
          <section className="rounded-3xl border border-emerald-200 bg-emerald-50 px-4 py-4 text-emerald-900 shadow-sm" data-testid="meal-subscription-confirmation">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 flex-shrink-0" />
              <div>
                <p className="font-semibold">Subscription confirmed for {confirmedPlan.name}</p>
                <p className="mt-1 text-sm text-emerald-800">
                  Meal type: {confirmedPlan.mealTypes.join(", ")} | Delivery windows: {confirmedPlan.deliverySlots.map((slot) => slot.label).join(", ")}
                </p>
              </div>
            </div>
          </section>
        )}

        <section className="grid gap-4 md:grid-cols-[1.15fr_0.85fr]">
          <Card className="border-orange-100 bg-white/90">
            <CardContent className="p-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-gray-800">
                <CalendarDays className="h-4 w-4 text-orange-500" />
                Selected plan overview
              </div>
              <div className="mt-3 space-y-2 text-sm text-gray-600">
                <p>
                  Current selection: <span className="font-semibold text-gray-900">{mealSubscriptionPlans.find((plan) => plan.id === selectedPlanId)?.name ?? "Pick a plan"}</span>
                </p>
                <p>Mock data is centralized in a reusable module so later API responses can replace the source without changing the UI composition.</p>
              </div>
            </CardContent>
          </Card>
          <Card className="border-violet-100 bg-violet-50/70">
            <CardContent className="p-5">
              <p className="text-sm font-semibold text-violet-950">Built for scale</p>
              <p className="mt-2 text-sm leading-6 text-violet-900/80">
                Each plan includes category, badges, slots, features, and pricing metadata so this screen can grow into dynamic partner-managed subscriptions later.
              </p>
            </CardContent>
          </Card>
        </section>

        <section className="space-y-6" data-testid="meal-subscription-sections">
          {mealSubscriptionSections.map((section) => (
            <div key={section.id} className="space-y-3">
              <div>
                <h2 className="text-xl font-bold text-gray-900">{section.title}</h2>
                <p className="text-sm text-gray-500">{section.description}</p>
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                {section.plans.map((plan) => (
                  <MealSubscriptionPlanCard
                    key={plan.id}
                    plan={plan}
                    isSelected={selectedPlanId === plan.id}
                    isSubscribed={confirmedPlanId === plan.id}
                    onSelect={setSelectedPlanId}
                    onSubscribe={handleSubscribe}
                  />
                ))}
              </div>
            </div>
          ))}
        </section>
      </main>

      <BottomNav />
    </div>
  );
}
