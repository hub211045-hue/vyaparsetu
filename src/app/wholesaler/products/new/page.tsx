import React from "react";
import { ProductForm } from "@/components/wholesaler/ProductForm";

export default function NewProductPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Add Wholesale Product</h1>
        <p className="text-sm text-slate-600">
          Upload a clear packshot image, set wholesale price, MRP, MOQ, and opening warehouse stock.
        </p>
      </div>
      <ProductForm />
    </div>
  );
}
