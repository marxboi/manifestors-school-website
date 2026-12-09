"use client";

import { ReactNode, useState } from "react";

export default function Tabs({
  tabs,
}: {
  tabs: { key: string; label: string; content: ReactNode }[];
}) {
  const [active, setActive] = useState(tabs[0].key);
  return (
    <div className="module-tabs">
      <div className="module-tab-list" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={active === t.key}
            className={active === t.key ? "module-tab active" : "module-tab"}
            onClick={() => setActive(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tabs.map((t) =>
        active === t.key ? (
          <div key={t.key} role="tabpanel">
            {t.content}
          </div>
        ) : null,
      )}
    </div>
  );
}
