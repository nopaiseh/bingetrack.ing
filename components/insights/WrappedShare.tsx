"use client";

import { useState } from "react";

export default function WrappedShare({ url }: { url: string }) {
  const [status, setStatus] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setStatus("链接已复制");
    } catch {
      setStatus("无法自动复制，请手动复制链接。");
    }
  }
  return (
    <div className="wrapped-share">
      <label un-text="sm fg-secondary" htmlFor="wrapped-share-url">
        报告链接
      </label>
      <div className="wrapped-share-controls">
        <input
          id="wrapped-share-url"
          className="surface-control focus-ring taste-select"
          value={url}
          readOnly
          onFocus={(event) => event.target.select()}
        />
        <button className="surface-control focus-ring taste-submit" type="button" onClick={copy}>
          复制链接
        </button>
      </div>
      {status && (
        <p role="status" un-text="sm fg-secondary">
          {status}
        </p>
      )}
    </div>
  );
}
