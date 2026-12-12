import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ExportDumpModal, sanitizeFilenamePart } from "./ExportDumpModal";

const mocks = vi.hoisted(() => ({ save: vi.fn(), mutate: vi.fn() }));

vi.mock("@tauri-apps/plugin-dialog", () => ({ save: mocks.save }));
vi.mock("../../../hooks/useDump", () => ({
  useExportDump: () => ({ status: "idle", isPending: false, mutate: mocks.mutate, reset: vi.fn() }),
}));
vi.mock("../../../hooks/useTables", () => ({
  useListTables: () => ({
    data: [
      { name: "orders", tableType: "table", rowEstimate: null },
      { name: "order_items", tableType: "table", rowEstimate: null },
      { name: "users", tableType: "table", rowEstimate: null },
      { name: "user_totals", tableType: "view", rowEstimate: null },
    ],
  }),
}));
vi.mock("../../../hooks/dashboard/useDashboardContext", () => ({
  useDashboardContext: () => ({
    connection: { config: { name: "Local", type: "postgres" } },
    connectionId: "c1",
    activeDatabase: "shop",
  }),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const checkbox = (name: string) => screen.getByRole<HTMLInputElement>("checkbox", { name });
const allCheckboxes = () => screen.getAllByRole<HTMLInputElement>("checkbox");
const exportButton = () => screen.getByRole<HTMLButtonElement>("button", { name: "Export" });

describe("sanitizeFilenamePart", () => {
  it("leaves ordinary names alone", () => {
    expect(sanitizeFilenamePart("Orel Postgres")).toBe("Orel Postgres");
  });

  it("replaces characters illegal on Windows/macOS filenames", () => {
    expect(sanitizeFilenamePart('a/b\\c:d*e?f"g<h>i|j')).toBe("a_b_c_d_e_f_g_h_i_j");
  });

  it("trims surrounding whitespace", () => {
    expect(sanitizeFilenamePart("  orel_dev  ")).toBe("orel_dev");
  });
});

describe("ExportDumpModal table picker", () => {
  it("lists every table, not views, all checked by default, and exports everything", async () => {
    mocks.save.mockResolvedValue("/tmp/shop.sql");
    render(<ExportDumpModal isOpen onClose={vi.fn()} />);
    expect(allCheckboxes()).toHaveLength(3);
    expect(screen.queryByRole("checkbox", { name: "user_totals" })).toBeNull();
    expect(allCheckboxes().every((el) => el.checked)).toBe(true);

    await userEvent.click(exportButton());
    await waitFor(() => expect(mocks.mutate).toHaveBeenCalled());
    expect(mocks.mutate.mock.calls[0][0]).toMatchObject({ connectionId: "c1", database: "shop", tables: undefined });
  });

  it("disables Export once nothing is selected", async () => {
    render(<ExportDumpModal isOpen onClose={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "None" }));
    expect(allCheckboxes().some((el) => el.checked)).toBe(false);
    expect(exportButton().disabled).toBe(true);

    await userEvent.click(checkbox("users"));
    expect(exportButton().disabled).toBe(false);
  });

  it("filters the list by search and selects only what it shows", async () => {
    render(<ExportDumpModal isOpen onClose={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "None" }));
    const search = screen.getByRole("searchbox", { name: "Search tables" });
    await userEvent.type(search, "ORDER");
    expect(allCheckboxes()).toHaveLength(2);
    expect(screen.queryByRole("checkbox", { name: "users" })).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "All" }));
    await userEvent.clear(search);
    expect(checkbox("orders").checked && checkbox("order_items").checked).toBe(true);
    expect(checkbox("users").checked).toBe(false);
  });

  it("starts from the initial selection and exports just the checked tables", async () => {
    mocks.save.mockResolvedValue("/tmp/shop.sql");
    render(<ExportDumpModal isOpen onClose={vi.fn()} initialSelection={["users"]} />);
    expect(checkbox("users").checked).toBe(true);
    expect(checkbox("orders").checked).toBe(false);

    await userEvent.click(checkbox("orders"));
    await userEvent.click(exportButton());
    await waitFor(() => expect(mocks.mutate).toHaveBeenCalled());
    expect(mocks.mutate.mock.calls[0][0].tables).toEqual(["users", "orders"]);
  });
});
