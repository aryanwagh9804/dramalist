import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { Button, Modal } from "glisse";
import { GlassSelect } from "./GlassSelect";
import { clearClientCache } from "../api";

interface SettingsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  region: string;
  onRegionChange: (region: string) => void;
}

export function SettingsModal({
  open,
  onOpenChange,
  region,
  onRegionChange,
}: SettingsModalProps) {
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!open) setNotice("");
  }, [open]);

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Preferences"
      closeButton
      size="md"
      footer={
        <Button variant="filled" tint="#e93922" onClick={() => onOpenChange(false)}>
          Done
        </Button>
      }
    >
      <div className="sheet-stack">
        <div className="filter-group">
          <span className="filter-label">Default Watch Region</span>
          <p style={{ margin: 0, fontSize: 12, color: "var(--text-muted)", lineHeight: 1.45 }}>
            Controls which country&apos;s Netflix, Prime Video, and Disney+ catalog availability is shown.
          </p>
          <GlassSelect
            value={region}
            onValueChange={(nextRegion) => {
              onRegionChange(nextRegion);
              setNotice(`Watch region switched to ${nextRegion}.`);
            }}
            items={[
              { value: "US", label: "United States (US)" },
              { value: "IN", label: "India (IN)" },
              { value: "KR", label: "South Korea (KR)" },
              { value: "GB", label: "United Kingdom (GB)" },
              { value: "CA", label: "Canada (CA)" },
              { value: "JP", label: "Japan (JP)" },
            ]}
          />
        </div>

        <Button
          variant="glass"
          size="lg"
          icon={<Trash2 size={15} />}
          onClick={() => {
            clearClientCache();
            setNotice("Local response cache cleared.");
          }}
        >
          Clear Local Cache
        </Button>

        {notice && <div style={{ fontSize: 12, color: "#34d399" }}>{notice}</div>}
      </div>
    </Modal>
  );
}
