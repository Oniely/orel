import { Button, Checkbox, Modal, SearchField, Spinner } from "@heroui/react";
import { CheckCircleIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { save } from "@tauri-apps/plugin-dialog";
import { useState } from "react";
import { useExportDump } from "../../../hooks/useDump";
import { useListTables } from "../../../hooks/useTables";
import { useDashboardContext } from "../../../hooks/dashboard/useDashboardContext";
import { getErrorMessage } from "../../../lib/error";

// ── Export database to .sql ──────────────────────────────────────────────────

interface ExportDumpModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Tables checked when the modal opens; every table when omitted */
  initialSelection?: string[];
}

// Characters illegal (or awkward) in Windows/macOS filenames
export function sanitizeFilenamePart(part: string): string {
  return part.replace(/[\\/:*?"<>|]/g, "_").trim();
}

function isoDate(): string {
  return new Date().toISOString().slice(0, 10); // YYYY-MM-DD, sorts correctly too
}

export function ExportDumpModal({ isOpen, onClose, initialSelection }: ExportDumpModalProps) {
  const { connection, connectionId, activeDatabase } = useDashboardContext();
  const exportDump = useExportDump();
  const { data: tableInfos = [] } = useListTables(connectionId, activeDatabase);
  const tables = tableInfos.filter((t) => t.tableType === "table").map((t) => t.name);
  // null until the user changes the selection, so the initial one follows the loaded table list
  const [picked, setPicked] = useState<string[] | null>(null);
  const [search, setSearch] = useState("");
  const checked = (picked ?? initialSelection ?? tables).filter((name) => tables.includes(name));
  const visible = tables.filter((name) => name.toLowerCase().includes(search.trim().toLowerCase()));
  // The mutation's status is the modal's state: idle → pending → success | error
  const exporting = exportDump.isPending;
  const name = activeDatabase ?? connection?.config.name ?? "database";

  const handleClose = () => {
    if (exporting) return;
    exportDump.reset();
    setPicked(null);
    setSearch("");
    onClose();
  };

  const toggle = (table: string, isSelected: boolean) =>
    setPicked(isSelected ? [...checked, table] : checked.filter((n) => n !== table));
  // Select all / none act on the tables the search shows
  const selectVisible = (isSelected: boolean) =>
    setPicked(isSelected ? [...new Set([...checked, ...visible])] : checked.filter((n) => !visible.includes(n)));

  const handleConfirm = async () => {
    if (!connectionId) return;
    const connectionName = connection?.config.name ?? "connection";
    // SQLite has no separate database name — avoid "name - name - date"
    const parts =
      activeDatabase && activeDatabase !== connectionName
        ? [connectionName, activeDatabase, isoDate()]
        : [connectionName, isoDate()];
    const defaultFileName = `${parts.map(sanitizeFilenamePart).join(" - ")}.sql`;
    const filePath = await save({
      defaultPath: defaultFileName,
      filters: [{ name: "SQL", extensions: ["sql"] }],
    });
    // Cancelled the native dialog — stay on the confirmation screen
    if (!filePath) return;
    exportDump.mutate({
      connectionId,
      // SQLite has no database name to check against
      database: connection?.config.type === "sqlite" ? null : activeDatabase,
      filePath,
      // Leaving `tables` out exports everything, views included
      tables: checked.length === tables.length ? undefined : checked,
    });
  };

  const summary = exportDump.data;

  return (
    <Modal>
      <Modal.Backdrop
        isOpen={isOpen}
        isDismissable={!exporting}
        isKeyboardDismissDisabled
        onOpenChange={(open) => {
          if (!open) handleClose();
        }}
      >
        <Modal.Container>
          <Modal.Dialog className="max-w-md w-full flex flex-col">
            <div
              className="flex flex-col"
              onKeyDown={(e) => {
                // Keys stop here so dashboard hotkeys behind the modal don't fire.
                // Tab is left alone for the modal's focus trap.
                if (e.key !== "Tab") e.stopPropagation();
                if (e.key === "Escape") {
                  e.preventDefault();
                  handleClose();
                }
              }}
            >
              <Modal.Header className="shrink-0 pb-5 px-1">
                <Modal.Heading className="text-base font-medium">Export database</Modal.Heading>
                {!exporting && <Modal.CloseTrigger />}
              </Modal.Header>

              <Modal.Body style={{ marginTop: 0 }} className="flex flex-col gap-2 pb-5 px-1 text-sm">
                {exportDump.status === "idle" && (
                  <>
                    <p>
                      Export <span className="font-mono font-medium" style={{ color: "var(--accent)" }}>{name}</span> on{" "}
                      <span className="font-medium" style={{ color: "var(--accent)" }}>{connection?.config.name}</span> to
                      a SQL file?
                    </p>
                    <div className="flex items-center gap-2">
                      <SearchField
                        aria-label="Search tables"
                        value={search}
                        onChange={setSearch}
                        className="flex-1"
                        variant="secondary"
                      >
                        <SearchField.Group>
                          <SearchField.SearchIcon />
                          <SearchField.Input placeholder="Search tables…" />
                          <SearchField.ClearButton className="-ml-4" />
                        </SearchField.Group>
                      </SearchField>
                      <Button variant="tertiary" onPress={() => selectVisible(true)}>
                        All
                      </Button>
                      <Button variant="tertiary" onPress={() => selectVisible(false)}>
                        None
                      </Button>
                    </div>
                    <div className="flex max-h-64 flex-col gap-1 overflow-y-auto rounded-lg border border-separator p-2">
                      {visible.map((table) => (
                        <Checkbox
                          key={table}
                          isSelected={checked.includes(table)}
                          onChange={(isSelected) => toggle(table, isSelected)}
                        >
                          <Checkbox.Control>
                            <Checkbox.Indicator />
                          </Checkbox.Control>
                          <Checkbox.Content className="font-mono text-xs">{table}</Checkbox.Content>
                        </Checkbox>
                      ))}
                      {visible.length === 0 && <span className="py-2 text-center text-xs text-muted">No tables</span>}
                    </div>
                    <span className="text-xs text-muted">
                      {checked.length} of {tables.length} tables selected
                      {checked.length > 0 && checked.length < tables.length && "; views are only exported with every table"}
                    </span>
                  </>
                )}

                {exportDump.status === "pending" && (
                  <div className="flex items-center gap-2.5">
                    <Spinner size="sm" />
                    <span>Exporting…</span>
                  </div>
                )}

                {exportDump.status === "success" && summary && (
                  <div className="flex items-start gap-2.5">
                    <CheckCircleIcon size={18} weight="fill" className="shrink-0 text-success" />
                    <div className="flex min-w-0 flex-col gap-1">
                      <span>
                        {summary.tablesExported.toLocaleString()} tables, {summary.viewsExported.toLocaleString()} views,{" "}
                        {summary.rowsExported.toLocaleString()} rows exported
                      </span>
                      <span className="break-all font-mono text-xs text-muted">{summary.filePath}</span>
                    </div>
                  </div>
                )}

                {exportDump.status === "error" && (
                  <p role="alert" className="flex items-start gap-2.5 text-danger">
                    <WarningCircleIcon size={18} className="shrink-0" />
                    <span className="min-w-0 break-words">{getErrorMessage(exportDump.error, "Export failed")}</span>
                  </p>
                )}
              </Modal.Body>

              <Modal.Footer style={{ marginTop: 0 }} className="flex justify-end gap-2 shrink-0">
                {exportDump.status === "idle" && (
                  <>
                    <Button autoFocus variant="outline" onPress={handleClose}>
                      Cancel
                    </Button>
                    <Button variant="primary" isDisabled={checked.length === 0} onPress={handleConfirm}>
                      Export
                    </Button>
                  </>
                )}
                {exportDump.status === "pending" && (
                  <Button variant="outline" isDisabled>
                    Cancel
                  </Button>
                )}
                {exportDump.status === "success" && (
                  <Button variant="primary" onPress={handleClose}>
                    Done
                  </Button>
                )}
                {exportDump.status === "error" && (
                  <>
                    <Button variant="outline" onPress={handleClose}>
                      Close
                    </Button>
                    <Button variant="primary" onPress={() => exportDump.reset()}>
                      Try again
                    </Button>
                  </>
                )}
              </Modal.Footer>
            </div>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}
