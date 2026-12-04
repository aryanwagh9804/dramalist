import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { Button, Modal } from "glisse";
import { clearClientCache } from "../api";
import { CATALOG_ITEMS, LANGUAGE_ITEMS, REGION_ITEMS } from "../constants";
import type { CatalogId } from "../types";
import { GlassSelect } from "./GlassSelect";

interface SettingsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  catalog: CatalogId;
  language: string;
  region: string;
  onCatalogChange: (catalog: CatalogId) => void;
  onLanguageChange: (language: string) => void;
  onRegionChange: (region: string) => void;
}

export function SettingsModal({
  open,
  onOpenChange,
  catalog,
  language,
  region,
  onCatalogChange,
  onLanguageChange,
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
          <span className="filter-label">Catalog</span>
          <GlassSelect
            value={catalog}
            onValueChange={(next) => {
              onCatalogChange(next as CatalogId);
              const label = CATALOG_ITEMS.find((c) => c.value === next)?.shortLabel || next;
              setNotice(`Catalog switched to ${label}.`);
            }}
            items={CATALOG_ITEMS}
          />
        </div>

        <div className="filter-group">
          <span className="filter-label">Metadata Language</span>
          <p style={{ margin: 0, fontSize: 12, color: "var(--text-muted)", lineHeight: 1.45 }}>
            Shows titles and synopses in your chosen language when available on TMDB.
          </p>
          <GlassSelect
            value={language}
            onValueChange={(nextLang) => {
              onLanguageChange(nextLang);
              const label = LANGUAGE_ITEMS.find((l) => l.value === nextLang)?.label || nextLang;
              setNotice(`Language switched to ${label}.`);
            }}
            items={LANGUAGE_ITEMS}
          />
        </div>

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
            items={REGION_ITEMS}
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
