"use client";

import { useFormStatus } from "react-dom";

export function ProductSubmitButton({ editing }: { editing: boolean }) {
  const { pending } = useFormStatus();
  return <button className="button-primary" type="submit" disabled={pending}>{pending ? "Menyimpan..." : editing ? "Simpan perubahan" : "Simpan produk"}</button>;
}
