import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AdminLayout } from "./index";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { DeliveryHub } from "@shared/schema";

const hubSchema = z.object({
  state: z.string().min(2, "State is required"),
  city: z.string().min(2, "City is required"),
  pincode: z.string().regex(/^\d{6}$/, "Pincode must be 6 digits"),
  active: z.boolean().default(true),
});

type HubFormData = z.infer<typeof hubSchema>;

export default function AdminDeliveryHubsPage() {
  const { toast } = useToast();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingHub, setEditingHub] = useState<DeliveryHub | null>(null);

  const { data: hubs = [], isLoading } = useQuery<DeliveryHub[]>({
    queryKey: ["/api/admin/delivery-hubs"],
  });

  const form = useForm<HubFormData>({
    resolver: zodResolver(hubSchema),
    defaultValues: {
      state: "Puducherry",
      city: "Puducherry",
      pincode: "",
      active: true,
    },
  });

  const refreshHubs = () => {
    queryClient.invalidateQueries({ queryKey: ["/api/admin/delivery-hubs"] });
  };

  const createMutation = useMutation({
    mutationFn: async (data: HubFormData) => {
      const response = await apiRequest("POST", "/api/admin/delivery-hubs", data);
      return response.json();
    },
    onSuccess: () => {
      refreshHubs();
      setIsDialogOpen(false);
      form.reset({ state: "Puducherry", city: "Puducherry", pincode: "", active: true });
      toast({ title: "Delivery hub created" });
    },
    onError: (error: Error) => {
      toast({ title: "Failed to create delivery hub", description: error.message, variant: "destructive" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: HubFormData }) => {
      const response = await apiRequest("PATCH", `/api/admin/delivery-hubs/${id}`, data);
      return response.json();
    },
    onSuccess: () => {
      refreshHubs();
      setIsDialogOpen(false);
      setEditingHub(null);
      toast({ title: "Delivery hub updated" });
    },
    onError: (error: Error) => {
      toast({ title: "Failed to update delivery hub", description: error.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/admin/delivery-hubs/${id}`);
    },
    onSuccess: () => {
      refreshHubs();
      toast({ title: "Delivery hub deleted" });
    },
    onError: (error: Error) => {
      toast({ title: "Failed to delete delivery hub", description: error.message, variant: "destructive" });
    },
  });

  const openCreateDialog = () => {
    setEditingHub(null);
    form.reset({ state: "Puducherry", city: "Puducherry", pincode: "", active: true });
    setIsDialogOpen(true);
  };

  const openEditDialog = (hub: DeliveryHub) => {
    setEditingHub(hub);
    form.reset({
      state: hub.state,
      city: hub.city,
      pincode: hub.pincode,
      active: hub.active,
    });
    setIsDialogOpen(true);
  };

  const onSubmit = (data: HubFormData) => {
    if (editingHub) {
      updateMutation.mutate({ id: editingHub._id, data });
      return;
    }

    createMutation.mutate(data);
  };

  return (
    <AdminLayout>
      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Delivery Hubs</h1>
          <p className="text-gray-500">Manage serviceable pincodes and instantly invalidate the pincode cache.</p>
        </div>
        <Button onClick={openCreateDialog} className="gap-2" data-testid="button-add-delivery-hub">
          <Plus className="h-4 w-4" />
          Add Hub
        </Button>
      </div>

      <div className="rounded-2xl border border-gray-100 bg-white shadow-sm">
        {isLoading ? (
          <div className="space-y-3 p-6">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-12 w-full rounded-xl" />
            ))}
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Pincode</TableHead>
                <TableHead>City</TableHead>
                <TableHead>State</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {hubs.map((hub) => (
                <TableRow key={hub._id}>
                  <TableCell className="font-semibold">{hub.pincode}</TableCell>
                  <TableCell>{hub.city}</TableCell>
                  <TableCell>{hub.state}</TableCell>
                  <TableCell>
                    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${hub.active ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>
                      {hub.active ? "Active" : "Inactive"}
                    </span>
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" size="icon" onClick={() => openEditDialog(hub)} data-testid={`button-edit-hub-${hub._id}`}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button variant="outline" size="icon" onClick={() => deleteMutation.mutate(hub._id)} data-testid={`button-delete-hub-${hub._id}`}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle>{editingHub ? "Edit Delivery Hub" : "Add Delivery Hub"}</DialogTitle>
          </DialogHeader>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="state"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>State</FormLabel>
                    <FormControl>
                      <Input {...field} data-testid="input-hub-state" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="city"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>City</FormLabel>
                    <FormControl>
                      <Input {...field} data-testid="input-hub-city" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="pincode"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Pincode</FormLabel>
                    <FormControl>
                      <Input {...field} value={field.value} onChange={(event) => field.onChange(event.target.value.replace(/\D/g, "").slice(0, 6))} data-testid="input-hub-pincode" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="active"
                render={({ field }) => (
                  <FormItem className="flex items-center justify-between rounded-2xl border border-gray-100 px-4 py-3">
                    <div>
                      <FormLabel className="mb-0">Hub Active</FormLabel>
                      <p className="text-xs text-gray-500">If inactive, customers see the Coming Soon screen.</p>
                    </div>
                    <FormControl>
                      <Switch checked={field.value} onCheckedChange={field.onChange} data-testid="switch-hub-active" />
                    </FormControl>
                  </FormItem>
                )}
              />

              <Button type="submit" className="w-full" disabled={createMutation.isPending || updateMutation.isPending}>
                {editingHub ? "Update Hub" : "Create Hub"}
              </Button>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}