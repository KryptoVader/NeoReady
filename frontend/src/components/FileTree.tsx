import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronRight, ChevronDown, Folder, File,
  CheckCircle2, Loader2
} from 'lucide-react';
import { formatSize } from './CardVisualizer';

// ── Types ──────────────────────────────────────────

export interface TreeNodeData {
  name: string;
  path: string;
  is_dir: boolean;
  has_children?: boolean;
  size?: number;
}

interface FileTreeProps {
  rootNodes: TreeNodeData[];
  selectedPaths: Set<string>;
  expandedPaths: Set<string>;
  highlightedPath: string | null;
  currentPath: string;
  totalSelectedSize?: number;
  onToggleSelection: (path: string) => void;
  onToggleExpand: (path: string) => void;
  onNavigate: (path: string) => void;
}

// ── Checkbox ───────────────────────────────────────

const Checkbox = ({ checked, onChange }: { checked: boolean; onChange: () => void }) => (
  <button
    onClick={(e) => { e.stopPropagation(); onChange(); }}
    className={`w-[16px] h-[16px] rounded border transition-all flex items-center justify-center shrink-0 ${
      checked
        ? 'bg-[var(--accent)] border-[var(--accent)]'
        : 'border-[var(--border-active)] hover:border-[var(--text-dim)] bg-transparent'
    }`}
  >
    {checked && <CheckCircle2 size={11} className="text-white" />}
  </button>
);

// ── Tree Node ──────────────────────────────────────

const TreeNode = ({
  node, level, selectedPaths, expandedPaths, highlightedPath, currentPath,
  onToggleSelection, onToggleExpand, onNavigate,
}: {
  node: TreeNodeData;
  level: number;
} & Omit<FileTreeProps, 'rootNodes' | 'totalSelectedSize'>) => {
  const [children, setChildren] = useState<TreeNodeData[]>([]);
  const [loading, setLoading] = useState(false);
  const nodeRef = useRef<HTMLDivElement>(null);

  const isExpanded = expandedPaths.has(node.path);
  const isSelected = selectedPaths.has(node.path);
  const isHighlighted = highlightedPath === node.path;
  const isCurrent = currentPath === node.path;

  useEffect(() => {
    if (isExpanded && node.is_dir && children.length === 0 && !loading) {
      const load = async () => {
        setLoading(true);
        try {
          if (window.pywebview?.api) {
            const res = await window.pywebview.api.browse_directory(node.path);
            setChildren(res || []);
          }
        } finally { setLoading(false); }
      };
      load();
    }
  }, [isExpanded]);

  useEffect(() => {
    if (isHighlighted && nodeRef.current) {
      nodeRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [isHighlighted]);

  const handleChevronClick = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!node.is_dir) return;
    if (!isExpanded && children.length === 0) {
      setLoading(true);
      try {
        if (window.pywebview?.api) {
          const res = await window.pywebview.api.browse_directory(node.path);
          setChildren(res || []);
        }
      } finally { setLoading(false); }
    }
    onToggleExpand(node.path);
  };

  const handleNameClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (node.is_dir) onNavigate(node.path);
  };

  return (
    <div className="select-none">
      <div
        ref={nodeRef}
        className={`tree-node flex items-center gap-1.5 py-[5px] px-1.5 rounded-lg group cursor-pointer
          ${isHighlighted ? 'tree-node-highlighted' : ''}
          ${isCurrent ? 'tree-node-current' : ''}
          ${isSelected ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]'}
        `}
        style={{ paddingLeft: `${level * 14 + 6}px` }}
      >
        {/* Chevron */}
        <div
          onClick={handleChevronClick}
          className="p-0.5 hover:bg-[var(--bg-active)] rounded transition-colors opacity-50 group-hover:opacity-100"
        >
          {node.is_dir ? (
            isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />
          ) : (
            <div className="w-[13px]" />
          )}
        </div>

        {/* Checkbox */}
        <Checkbox checked={isSelected} onChange={() => onToggleSelection(node.path)} />

        {/* Name + Icon */}
        <div
          className="flex items-center gap-1.5 flex-1 min-w-0 hover:text-[var(--text-primary)] transition-colors"
          onClick={handleNameClick}
        >
          {node.is_dir
            ? <Folder size={13} className="shrink-0 opacity-60" />
            : <File size={13} className="shrink-0 opacity-60" />
          }
          <span className="text-[12.5px] truncate">{node.name}</span>
        </div>

        {/* Size */}
        {node.size != null && (
          <span className="text-[10px] text-[var(--text-dim)] shrink-0">
            {node.is_dir
              ? `${(node.size / 1024 / 1024 / 1024).toFixed(1)} GB`
              : `${(node.size / 1024 / 1024).toFixed(1)} M`
            }
          </span>
        )}
      </div>

      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="overflow-hidden"
          >
            {loading ? (
              <div className="py-2 flex justify-center" style={{ paddingLeft: `${(level + 1) * 14 + 16}px` }}>
                <Loader2 size={12} className="animate-spin text-[var(--text-dim)]" />
              </div>
            ) : (
              children.map((child, i) => (
                <TreeNode
                  key={child.path || i}
                  node={child}
                  level={level + 1}
                  selectedPaths={selectedPaths}
                  expandedPaths={expandedPaths}
                  highlightedPath={highlightedPath}
                  currentPath={currentPath}
                  onToggleSelection={onToggleSelection}
                  onToggleExpand={onToggleExpand}
                  onNavigate={onNavigate}
                />
              ))
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

// ── Main Tree Component ────────────────────────────

const FileTree: React.FC<FileTreeProps> = (props) => {
  return (
    <div className="tree-panel">
      {/* Header: title + subtitle only */}
      <div className="tree-panel-header">
        <div className="tree-panel-title">Files</div>
        <div className="tree-panel-subtitle">Local storage</div>
      </div>

      {/* Tree content */}
      <div className="tree-panel-content">
        {props.rootNodes.map((node, i) => (
          <TreeNode
            key={node.path || i}
            node={node}
            level={0}
            selectedPaths={props.selectedPaths}
            expandedPaths={props.expandedPaths}
            highlightedPath={props.highlightedPath}
            currentPath={props.currentPath}
            onToggleSelection={props.onToggleSelection}
            onToggleExpand={props.onToggleExpand}
            onNavigate={props.onNavigate}
          />
        ))}
      </div>

      {/* Footer: selected count + total size */}
      <div className="tree-panel-footer">
        <div className="tree-footer-row">
          <span className="tree-footer-label">Selected</span>
          <span className="tree-footer-count">{props.selectedPaths.size}</span>
        </div>
        <div className="tree-footer-row">
          <span className="tree-footer-label">Size</span>
          <span className="tree-footer-size">
            {props.totalSelectedSize != null ? formatSize(props.totalSelectedSize) : '—'}
          </span>
        </div>
      </div>
    </div>
  );
};

export default FileTree;