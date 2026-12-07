"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { LoadingState } from "@/components/ui";
import {
  ProductForm,
  type ProductInitialData,
} from "@/components/wholesaler/ProductForm";

export default function EditProductPage() {
  const params = useParams<{ id: string }>();
  const [product, setProduct] = useState<ProductInitialData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch(`/api/wholesaler/products/${params.id}`)
      .then((r) => r.json())
      .then((d) => {
        if (active) setProduct(d.product ?? null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [params.id]);

  if (loading) return <LoadingState label="Loading product record..." />;
  if (!product) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">
        Product not found or does not belong to your business.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Edit Product</h1>
        <p className="text-sm text-slate-600">Updating {product.name}</p>
      </div>
      <ProductForm initial={product} />
    </div>
  );
}
