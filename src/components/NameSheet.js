"use client";

import { useRef, useState } from "react";
import Sheet from "@/src/components/ui/Sheet";

export default function NameSheet({ title, initial, onSubmit, onClose }) {
  const [name, setName] = useState(initial);
  const input = useRef(null);
  return (
    <Sheet title={title} onClose={onClose} initialFocus={input}>
      {(close) => (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            onSubmit(name.trim());
            close();
          }}
        >
          <input
            ref={input}
            className="input"
            aria-label="Name"
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onFocus={(e) => e.target.select()}
          />
          <button className="btn btn-primary btn-full" style={{ marginTop: 14 }} disabled={!name.trim()}>
            Save
          </button>
        </form>
      )}
    </Sheet>
  );
}
