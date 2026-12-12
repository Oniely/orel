import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TableInfo } from "../../../types/database";
import { Sidebar } from "./Sidebar";

const context = {
  connection: { config: { name: "Local", type: "postgres" } },
  connectionId: "conn",
  activeDatabase: "app",
  activeTableName: "orders" as string | null,
  databaseKey: "conn::app",
};
const tables: TableInfo[] = [
  { name: "orders", tableType: "table", rowEstimate: null },
  { name: "users", tableType: "table", rowEstimate: null },
  { name: "active_users", tableType: "view", rowEstimate: null },
];

vi.mock("@tauri-apps/plugin-dialog", () => ({ save: vi.fn() }));
vi.mock("../../../hooks/useDump", () => ({
  useExportDump: () => ({ status: "idle", isPending: false, mutate: vi.fn(), reset: vi.fn() }),
}));
vi.mock("../../../hooks/dashboard/useDashboardContext", () => ({ useDashboardContext: () => context }));
vi.mock("../../../hooks/dashboard/useDashboardCommands", () => ({
  useDashboardCommands: () => ({ openTable: vi.fn(), openQuery: vi.fn(), disconnect: vi.fn() }),
}));
vi.mock("../../../hooks/useTables", () => ({
  useListTables: () => ({ data: tables, isLoading: false, error: null }),
  useDropTables: () => ({ mutate: vi.fn(), reset: vi.fn(), isPending: false, isError: false }),
}));
vi.mock("../../../stores/dashboard.store", () => ({
  useDashboardStore: (select: (state: { sidebarOpen: boolean }) => unknown) => select({ sidebarOpen: true }),
  useDashboardStoreApi: () => ({ getState: () => ({ closeTab: vi.fn() }) }),
}));

const scrollIntoView = vi.fn();

beforeEach(() => {
  context.activeTableName = "orders";
  Element.prototype.scrollIntoView = scrollIntoView;
  scrollIntoView.mockClear();
});

afterEach(cleanup);

describe("Sidebar active table", () => {
  it("scrolls the open table into view and follows tab switches", () => {
    const { rerender } = render(<Sidebar />);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect((scrollIntoView.mock.contexts[0] as HTMLElement).dataset.sidebarItem).toBe("orders");

    context.activeTableName = "active_users";
    rerender(<Sidebar />);
    expect(scrollIntoView).toHaveBeenCalledTimes(2);
    expect((scrollIntoView.mock.contexts[1] as HTMLElement).dataset.sidebarItem).toBe("active_users");
  });
});

describe("Sidebar export", () => {
  it("opens the export modal with the right-clicked table checked", async () => {
    render(<Sidebar />);
    fireEvent.contextMenu(screen.getByText("users"));
    await userEvent.click(screen.getByRole("button", { name: "Export table…" }));

    expect(screen.getByRole<HTMLInputElement>("checkbox", { name: "users" }).checked).toBe(true);
    expect(screen.getByRole<HTMLInputElement>("checkbox", { name: "orders" }).checked).toBe(false);
  });

  it("only offers Export on tables, not views", () => {
    render(<Sidebar />);
    fireEvent.contextMenu(screen.getByText("active_users"));
    expect(screen.queryByRole("button", { name: /^Export/ })).toBeNull();
  });
});
