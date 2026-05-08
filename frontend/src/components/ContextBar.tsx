import React from 'react';
import { Folder, File, ShieldCheck } from 'lucide-react';
import { formatSize } from './CardVisualizer';

// ── Types ──────────────────────────────────────────

interface PathMeta {
  name: string;
  path: string;
  created: string;
  modified: string;
  is_dir: boolean;
}

export interface ItemColor {
  rgb: string;
  label: string;
}

interface ContextBarProps {
  metadata: PathMeta | null;
  previewItem: { name: string; size: number; is_dir: boolean; file_count?: number; path?: string } | null;
  totalSize: number;
  fileCount: number;
  itemColor?: ItemColor;
}

// ── Helpers ────────────────────────────────────────

function buildPathCrumbs(path: string): string {
  const parts = path.replace(/\\/g, '/').split('/').filter(Boolean);
  if (parts.length <= 3) return parts.join(' › ');
  return parts[0] + ' › … › ' + parts[parts.length - 2] + ' › ' + parts[parts.length - 1];
}

// ── Component ──────────────────────────────────────

const ContextBar: React.FC<ContextBarProps> = ({
  metadata, previewItem, totalSize, fileCount, itemColor,
}) => {
  const displayItem = previewItem || metadata;
  const rgb = itemColor?.rgb ?? '212, 113, 78';

  const displayName = displayItem?.name ?? '—';
  const displayPath = displayItem
    ? buildPathCrumbs((previewItem as any)?.path ?? metadata?.path ?? '')
    : '—';
  const displaySize = previewItem ? formatSize(previewItem.size) : formatSize(totalSize);
  const displayType = previewItem
    ? (previewItem.is_dir ? 'Folder' : 'File')
    : 'Folder';
  const displayFileCount = previewItem?.file_count != null
    ? previewItem.file_count.toLocaleString()
    : fileCount.toLocaleString();

  // Rough folder count: assume ~10% of file_count are subdirs (placeholder when not available)
  const displayFolderCount = previewItem?.file_count != null
    ? Math.round(previewItem.file_count * 0.1).toLocaleString()
    : '—';

  return (
    <div className="info-dock">
      {/* Row 1: icon + name/path + stat pills */}
      <div className="info-dock-main">
        {/* Colored icon */}
        <div
          className="info-dock-icon"
          style={{
            background: `rgba(${rgb}, 0.15)`,
            color: `rgb(${rgb})`,
          }}
        >
          {displayItem?.is_dir === false
            ? <File size={22} />
            : <Folder size={22} />
          }
        </div>

        {/* Name + path */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="info-dock-name">{displayName}</div>
          <div className="info-dock-path">{displayPath}</div>
        </div>

        {/* Stat pills */}
        <div className="info-dock-stats">
          <div className="info-stat">
            <span className="info-stat-label">Size</span>
            <span className="info-stat-value">{displaySize}</span>
          </div>
          <div className="info-stat">
            <span className="info-stat-label">Folders</span>
            <span className="info-stat-value">{displayFolderCount}</span>
          </div>
          <div className="info-stat">
            <span className="info-stat-label">Files</span>
            <span className="info-stat-value">{displayFileCount}</span>
          </div>
          {metadata?.modified && !previewItem && (
            <div className="info-stat">
              <span className="info-stat-label">Modified</span>
              <span className="info-stat-value" style={{ fontSize: 12 }}>{metadata.modified}</span>
            </div>
          )}
        </div>
      </div>

      {/* Row 2: type/timestamps + action buttons */}
      <div className="info-dock-meta">
        <div style={{ display: 'flex', alignItems: 'center', flex: 1, minWidth: 0, flexWrap: 'wrap', gap: '2px 0' }}>
          <span className="info-meta-item">
            <span className="info-meta-label">Type</span>
            {displayType}
          </span>

          {metadata?.created && (
            <>
              <span className="info-dot" />
              <span className="info-meta-item">
                <span className="info-meta-label">Created</span>
                {metadata.created}
              </span>
            </>
          )}

          {metadata?.modified && (
            <>
              <span className="info-dot" />
              <span className="info-meta-item">
                <span className="info-meta-label">Accessed</span>
                {metadata.modified}
              </span>
            </>
          )}
        </div>

        {/* Action buttons */}
        <div className="info-dock-actions">
          <button className="info-action-btn" title="Security">
            <ShieldCheck size={13} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default ContextBar;