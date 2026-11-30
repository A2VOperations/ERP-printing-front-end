"use client";

import React from "react";
import Sidebar from "@/app/components/sidebar";
import Navbar from "@/app/components/navbar";

export default function AdminPricingRulesPage() {
  return (
    <div className="flex bg-[#F8FAFC] min-h-screen text-slate-800 font-sans antialiased">
      <Sidebar />
      <main className="flex-1 flex flex-col min-w-0">
        <Navbar />
        <div className="p-6 md:p-8">
          <h1 className="text-xl font-black text-slate-900">Pricing Rules</h1>
          <p className="text-xs text-slate-500 mt-1">
            Pricing rules configuration.
          </p>
        </div>
      </main>
    </div>
  );
}
