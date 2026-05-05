import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "wouter";
import { ChevronLeft, Pencil, Phone, Plus, Shield, Trash2, UserRoundPlus } from "lucide-react";
import type { EmergencyContact } from "@shared/schema";
import { BottomNav } from "@/components/BottomNav";
import { Header } from "@/components/Header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { queryClient } from "@/lib/queryClient";
import { createEmergencyContact, deleteEmergencyContact, getEmergencyContacts, updateEmergencyContact } from "@/lib/taxi-safety";

type ContactDraft = {
  name: string;
  phone: string;
  email: string;
  relationship: string;
};

const emptyDraft: ContactDraft = {
  name: "",
  phone: "",
  email: "",
  relationship: "",
};

export default function EmergencyContactsPage() {
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const { toast } = useToast();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<EmergencyContact | null>(null);
  const [draft, setDraft] = useState<ContactDraft>(emptyDraft);

  const { data: contacts = [], isLoading } = useQuery<EmergencyContact[]>({
    queryKey: ["/api/user/emergency-contacts"],
    enabled: !!user,
    queryFn: getEmergencyContacts,
  });

  const canAddMore = contacts.length < 5;

  const dialogTitle = useMemo(() => editingContact ? "Edit emergency contact" : "Add emergency contact", [editingContact]);

  const upsertMutation = useMutation({
    mutationFn: async () => {
      if (editingContact) {
        return updateEmergencyContact(editingContact.id, draft);
      }
      return createEmergencyContact(draft);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/user/emergency-contacts"] });
      setDialogOpen(false);
      setEditingContact(null);
      setDraft(emptyDraft);
      toast({
        title: editingContact ? "Emergency contact updated" : "Emergency contact saved",
        description: "This contact will be used for ride SOS alerts.",
      });
    },
    onError: (error: Error) => {
      toast({ title: "Unable to save contact", description: error.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteEmergencyContact,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/user/emergency-contacts"] });
      toast({ title: "Emergency contact removed" });
    },
    onError: (error: Error) => {
      toast({ title: "Unable to remove contact", description: error.message, variant: "destructive" });
    },
  });

  if (!user) {
    return (
      <div className="min-h-screen bg-gray-50 pb-20">
        <Header />
        <main className="mx-auto max-w-lg px-4 py-8 text-center">
          <Shield className="mx-auto mb-4 h-12 w-12 text-red-300" />
          <h2 className="mb-2 text-xl font-semibold text-gray-800">Safety settings require login</h2>
          <p className="mb-6 text-sm text-gray-500">Sign in to manage the contacts used for taxi SOS alerts.</p>
          <Link href="/auth">
            <Button data-testid="button-login-safety">Login</Button>
          </Link>
        </main>
        <BottomNav />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 pb-20">
      <Header />

      <main className="mx-auto max-w-lg space-y-4 px-4 py-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => setLocation("/profile")} data-testid="button-back-safety">
            <ChevronLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-xl font-bold text-gray-900">Safety Toolkit</h1>
            <p className="text-sm text-gray-500">Emergency contacts are encrypted and used for taxi SOS alerts.</p>
          </div>
        </div>

        <Card className="border-red-100 bg-red-50/80 p-4">
          <div className="flex items-start gap-3">
            <div className="rounded-full bg-red-100 p-2">
              <Shield className="h-5 w-5 text-red-600" />
            </div>
            <div>
              <p className="font-semibold text-gray-900">Safety recommendations</p>
              <p className="mt-1 text-sm text-gray-600">Add at least two trusted contacts so your ride details can be shared instantly if you trigger SOS during a trip.</p>
            </div>
          </div>
        </Card>

        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-gray-800">Emergency contacts</p>
            <p className="text-xs text-gray-500">{contacts.length}/5 contacts saved</p>
          </div>
          <Button
            onClick={() => {
              setEditingContact(null);
              setDraft(emptyDraft);
              setDialogOpen(true);
            }}
            disabled={!canAddMore}
            data-testid="button-add-emergency-contact"
          >
            <Plus className="mr-2 h-4 w-4" />
            Add
          </Button>
        </div>

        {isLoading ? (
          <Card className="p-6 text-sm text-gray-500">Loading safety contacts...</Card>
        ) : contacts.length === 0 ? (
          <Card className="p-8 text-center">
            <UserRoundPlus className="mx-auto mb-3 h-10 w-10 text-gray-300" />
            <p className="font-medium text-gray-700">No emergency contacts saved</p>
            <p className="mt-1 text-sm text-gray-500">Add trusted people who should receive your live taxi details during an emergency.</p>
          </Card>
        ) : (
          <div className="space-y-3">
            {contacts.map((contact) => (
              <Card key={contact.id} className="p-4" data-testid={`card-emergency-contact-${contact.id}`}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-gray-900">{contact.name}</p>
                    <p className="text-sm text-gray-500">{contact.relationship}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => {
                        setEditingContact(contact);
                        setDraft({
                          name: contact.name,
                          phone: contact.phone,
                          email: contact.email || "",
                          relationship: contact.relationship,
                        });
                        setDialogOpen(true);
                      }}
                      data-testid={`button-edit-emergency-contact-${contact.id}`}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => deleteMutation.mutate(contact.id)}
                      disabled={deleteMutation.isPending}
                      data-testid={`button-delete-emergency-contact-${contact.id}`}
                    >
                      <Trash2 className="h-4 w-4 text-red-500" />
                    </Button>
                  </div>
                </div>

                <div className="mt-4 space-y-2 text-sm text-gray-600">
                  <div className="flex items-center gap-2">
                    <Phone className="h-4 w-4 text-gray-400" />
                    <span>{contact.phone}</span>
                  </div>
                  {contact.email ? (
                    <div className="flex items-center gap-2">
                      <Shield className="h-4 w-4 text-gray-400" />
                      <span>{contact.email}</span>
                    </div>
                  ) : null}
                </div>
              </Card>
            ))}
          </div>
        )}
      </main>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dialogTitle}</DialogTitle>
            <DialogDescription>These contacts will receive your taxi ride details if you trigger the SOS button.</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="contact-name">Name</Label>
              <Input id="contact-name" value={draft.name} onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="contact-relationship">Relationship</Label>
              <Input id="contact-relationship" value={draft.relationship} onChange={(event) => setDraft((current) => ({ ...current, relationship: event.target.value }))} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="contact-phone">Phone</Label>
              <Input id="contact-phone" value={draft.phone} onChange={(event) => setDraft((current) => ({ ...current, phone: event.target.value }))} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="contact-email">Email (optional)</Label>
              <Input id="contact-email" value={draft.email} onChange={(event) => setDraft((current) => ({ ...current, email: event.target.value }))} />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button
              onClick={() => upsertMutation.mutate()}
              disabled={upsertMutation.isPending || !draft.name || !draft.phone || !draft.relationship}
              data-testid="button-save-emergency-contact"
            >
              {upsertMutation.isPending ? "Saving..." : editingContact ? "Save changes" : "Save contact"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <BottomNav />
    </div>
  );
}