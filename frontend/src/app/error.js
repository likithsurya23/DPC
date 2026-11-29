"use client";

import Button from "@/components/ui/Button";

export default function Error({ error, reset }) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[50vh] p-4 text-center">
      <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
      <p className="text-sm text-gray-500 mb-4">{error?.message || "An unexpected error occurred."}</p>
      <Button onClick={() => reset()}>
        Try again
      </Button>
    </div>
  );
}
