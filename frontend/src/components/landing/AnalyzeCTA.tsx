"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import AnalyzeModal from "./AnalyzeModal";

export default function AnalyzeCTA({ className = "bg-primary text-on-primary" }: { className?: string }) {
  const { isAuthenticated } = useAuth();
  const router = useRouter();
  const [isAnalyzeModalOpen, setIsAnalyzeModalOpen] = useState(false);

  const handleClick = () => {
    if (!isAuthenticated) {
      router.push("/auth/login");
    } else {
      setIsAnalyzeModalOpen(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`rounded-full px-5 py-3 text-sm leading-5 transition-[opacity,scale] duration-200 hover:opacity-90 active:scale-[0.98] ${className}`}
      >
        Analyze a repository
      </button>

      <AnalyzeModal isOpen={isAnalyzeModalOpen} onClose={() => setIsAnalyzeModalOpen(false)} />
    </>
  );
}
