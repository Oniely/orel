import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Sidebar } from "./Sidebar";

vi.mock("@tauri-apps/plugin-dialog", () => ({ save: vi.fn() }));
vi.mock("../../../hooks/useDump", () => ({
  useExportDump: () => ({ status: "idle", isPending: false, mutate: vi.fn(), reset: vi.fn() }),
}));
vi.mock("../../../hooks/useTables", () => ({
  useListTables: () => ({
    data: [
      { name: "orders", tableType: "table", rowEstimate: null },
      { name: "users", tableType: "table", rowEstimate: null },
      { name: "user_totals", tableType: "view", rowEstimate: null },
    ],
    isLoading: false,
    error: null,
  }),
  useDropTables: () => ({ isPending: false, isError: false, mutate: vi.fn(), reset: vi.fn() }),
}));
vi.mock("../../../hooks/dashboard/useDashboardContext", () => ({
  useDashboardContext: () => ({
    connection: { config: { name: "Local", type: "postgres" } },
    connectionId: "c1",
    activeDatabase: "shop",
    activeTableName: null,
    databaseKey: "c1::shop",
  }),
}));
vi.mock("../../../hooks/dashboard/useDashboardCommands", () => ({
  useDashboardCommands: () => ({ openTable: vi.fn(), openQuery: vi.fn(), disconnect: vi.fn() }),
}));
vi.mock("../../../stores/dashboard.store", () => ({
  useDashboardStore: (select: (state: unknown) => unknown) => select({ sidebarOpen: true }),
  useDashboardStoreApi: () => ({ getState: () => ({ closeTab: vi.fn() }) }),
}));

afterEach(cleanup);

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
    fireEvent.contextMenu(screen.getByText("user_totals"));
    expect(screen.queryByRole("button", { name: /^Export/ })).toBeNull();
  });
});
