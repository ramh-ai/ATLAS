import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { canCreateEvent } from "@/lib/rbac";
import { AppShell } from "@/components/AppShell";
import { NewEventForm } from "./NewEventForm";

export const dynamic = "force-dynamic";

export default async function NewEventPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!canCreateEvent(user.globalRole)) redirect("/dashboard");

  return (
    <AppShell
      user={{
        id: user.id,
        email: user.email,
        name: user.name,
        affiliation: user.affiliation,
        globalRole: user.globalRole,
      }}
      title="Nouvelle proposition (M1)"
      subtitle="Renseignez la manifestation scientifique, enregistrez en brouillon ou soumettez au circuit RG-02"
    >
      <NewEventForm
        defaultFacultyId={user.facultyId}
        defaultDepartmentId={user.departmentId}
        defaultLaboratoryId={user.laboratoryId}
      />
    </AppShell>
  );
}
