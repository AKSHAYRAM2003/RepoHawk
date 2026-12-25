"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import AnalyzeModal from "./AnalyzeModal";

export default function AnalyzeCTA({ className = "" }: { className?: string }) {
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
        className={`btn-brand rounded-full px-5 py-3 text-sm leading-5 ${className}`}
      >
        Analyze a repository
      </button>

      <AnalyzeModal isOpen={isAnalyzeModalOpen} onClose={() => setIsAnalyzeModalOpen(false)} />
    </>
  );
}
