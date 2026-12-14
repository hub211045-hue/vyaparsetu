import React from "react";

export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="vs-page-transition w-full min-w-0 flex-1 flex flex-col">{children}</div>;
}
