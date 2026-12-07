import React from "react";

export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="vs-page-transition flex-1 flex flex-col">{children}</div>;
}
