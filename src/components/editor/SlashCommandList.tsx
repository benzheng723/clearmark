"use client";

import {
  forwardRef,
  useImperativeHandle,
  useState,
  useCallback,
} from "react";
import type { SlashCommandItem } from "@/extensions/slash-command";

export interface SlashCommandListRef {
  onKeyDown: (props: { event: KeyboardEvent }) => boolean;
}

interface SlashCommandListProps {
  items: SlashCommandItem[];
  command: (item: SlashCommandItem) => void;
}

const SlashCommandList = forwardRef<SlashCommandListRef, SlashCommandListProps>(
  ({ items, command }, ref) => {
    const [selectedIndex, setSelectedIndex] = useState(0);
    const [prevItemCount, setPrevItemCount] = useState(items.length);

    // React-endorsed pattern: adjust state during render
    if (items.length !== prevItemCount) {
      setPrevItemCount(items.length);
      setSelectedIndex(0);
    }

    const selectItem = useCallback(
      (index: number) => {
        const item = items[index];
        if (item) {
          command(item);
        }
      },
      [items, command]
    );

    useImperativeHandle(ref, () => ({
      onKeyDown: ({ event }: { event: KeyboardEvent }) => {
        if (event.key === "ArrowUp") {
          setSelectedIndex((prev) => (prev + items.length - 1) % items.length);
          return true;
        }
        if (event.key === "ArrowDown") {
          setSelectedIndex((prev) => (prev + 1) % items.length);
          return true;
        }
        if (event.key === "Enter") {
          selectItem(selectedIndex);
          return true;
        }
        return false;
      },
    }));

    if (items.length === 0) {
      return (
        <div
          className="rounded-lg border shadow-lg p-3 text-sm text-muted-foreground"
          style={{
            background: "var(--background)",
            borderColor: "var(--border)",
          }}
        >
          No matching commands
        </div>
      );
    }

    return (
      <div
        className="rounded-lg border shadow-lg overflow-hidden py-1 min-w-[220px]"
        style={{
          background: "var(--background)",
          borderColor: "var(--border)",
        }}
      >
        {items.map((item, index) => (
          <button
            key={item.id}
            onClick={() => selectItem(index)}
            className={`w-full flex items-center gap-3 px-3 py-2 text-left text-sm transition-colors ${
              index === selectedIndex
                ? "bg-accent/10 text-foreground"
                : "text-foreground hover:bg-muted"
            }`}
          >
            <span className="text-base w-6 text-center">{item.icon}</span>
            <div className="flex-1 min-w-0">
              <div className="font-medium">{item.label}</div>
              <div className="text-xs text-muted-foreground truncate">
                {item.description}
              </div>
            </div>
          </button>
        ))}
      </div>
    );
  }
);

SlashCommandList.displayName = "SlashCommandList";

export default SlashCommandList;
