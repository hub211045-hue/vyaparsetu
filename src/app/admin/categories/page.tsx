"use client";

import React, { useEffect, useState } from "react";
import { Plus, Power, Trash2 } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import { Card, LoadingState, Modal, StatusBadge } from "@/components/ui";

interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  sortOrder: number;
  isActive: boolean;
  _count: { products: number };
}

export default function AdminCategoriesPage() {
  const { pushToast } = useToast();
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);

  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [sortOrder, setSortOrder] = useState("10");

  useEffect(() => {
    let active = true;
    fetch("/api/categories?all=true")
      .then((r) => r.json())
      .then((d) => {
        if (active) setCategories(d.categories ?? []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  async function addCategory(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        description,
        sortOrder: Number(sortOrder) || 0,
      }),
    });
    const json = await res.json();
    if (res.ok) {
      pushToast("Category added!", "success");
      setModalOpen(false);
      setName("");
      setDescription("");
      setReloadTick((t) => t + 1);
    } else {
      pushToast(json.error || "Failed", "error");
    }
  }

  async function toggleActive(cat: CategoryItem) {
    const res = await fetch(`/api/categories/${cat.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !cat.isActive }),
    });
    if (res.ok) {
      pushToast(cat.isActive ? "Category deactivated" : "Category activated", "info");
      setReloadTick((t) => t + 1);
    }
  }

  async function deleteCat(cat: CategoryItem) {
    if (!confirm(`Delete category "${cat.name}"?`)) return;
    const res = await fetch(`/api/categories/${cat.id}`, { method: "DELETE" });
    const json = await res.json();
    if (res.ok) {
      pushToast("Category deleted", "success");
      setReloadTick((t) => t + 1);
    } else {
      pushToast(json.error || "Cannot delete category", "error");
    }
  }

  if (loading) return <LoadingState label="Loading product taxonomy..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Product Categories</h1>
          <p className="text-sm text-slate-600">
            Configure top-level wholesale taxonomy available across distributor catalogues.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0071e3] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#005bb5] transition-colors"
        >
          <Plus className="h-4 w-4" />
          Add Category
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {categories.map((c) => (
          <Card key={c.id} className="p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900">{c.name}</h3>
                <p className="text-xs font-mono text-slate-400">{c.slug}</p>
              </div>
              <StatusBadge status={c.isActive ? "ACTIVE" : "CANCELLED"} />
            </div>
            {c.description && <p className="text-xs text-slate-600">{c.description}</p>}
            <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
              <span className="font-semibold text-slate-600">
                {c._count.products} SKUs · Order #{c.sortOrder}
              </span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => toggleActive(c)}
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                  title="Toggle active"
                >
                  <Power className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => deleteCat(c)}
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:text-rose-600"
                  title="Delete unused category"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </Card>
        ))}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Add Product Category"
      >
        <form onSubmit={addCategory} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Category Name *
            </label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              placeholder="e.g. Dry Fruits & Nuts"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Description
            </label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Display Order
            </label>
            <input
              type="number"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#0071e3] px-4 py-2 text-xs font-semibold text-white"
            >
              Create Category
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
