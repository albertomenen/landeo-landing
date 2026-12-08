export const checkoutSections = [
  {
    icon: "◎", view: "universal", name: ["Perfil", "Profile"],
    where: ["Perfil → Perfil universal", "Profile → Universal profile"],
    instruction: ["Sube tu CV y actualiza tus datos, experiencia y preferencias. Landeo reutiliza esta información cuando preparas una candidatura.", "Upload your résumé and update your details, experience and preferences. Landeo reuses this information when you prepare an application."],
  },
  {
    icon: "⌁", view: "jobs", name: ["Empleos", "Jobs"],
    where: ["Empleos", "Jobs"],
    instruction: ["Filtra por puesto, ubicación o modalidad. Abre una oferta para revisar sus requisitos y el canal de postulación antes de decidir.", "Filter by role, location or work setup. Open a job to review its requirements and application method before you decide."],
  },
  {
    icon: "♡", view: "saved", name: ["Guardados", "Saved"],
    where: ["Guardados", "Saved"],
    instruction: ["Pulsa el corazón en una oferta que te interese. Encontrarás esa oferta en Guardados cuando quieras volver a revisarla.", "Select the heart on a job you like. Find that job again in Saved when you’re ready to review it."],
  },
  {
    icon: "✦", view: "cover-letter", name: ["Carta con IA", "AI cover letter"],
    where: ["Menú → Carta con IA", "Menu → AI cover letter"],
    instruction: ["Añade ejemplos, logros y el tono que prefieres. Revisa y edita el borrador adaptado a cada oferta antes de enviarlo.", "Add examples, achievements and your preferred tone. Review and edit the draft tailored to each job before sending."],
  },
  {
    icon: "⚡", view: "auto-apply", name: ["Auto Apply", "Auto Apply"],
    where: ["Auto Apply", "Auto Apply"],
    instruction: ["Configura los puestos, ubicaciones y empresas que quieres evitar. Revisa los requisitos y autoriza el envío solo cuando quieras activarlo. Puedes pausarlo en esta misma pantalla.", "Set your target roles, locations and companies to exclude. Review the requirements and authorize sending when you’re ready to enable it. You can pause it from the same screen."],
  },
  {
    icon: "↗", view: "applications", name: ["Candidaturas", "Applications"],
    where: ["Candidaturas · Procesos en móvil", "Applications · Processes on mobile"],
    instruction: ["Abre cada candidatura para ver qué se ha enviado y si queda algún paso pendiente. Añade notas o apunta el próximo seguimiento.", "Open an application to see what was sent and whether it needs another step. Add notes or record your next follow-up."],
  },
  {
    icon: "◌", view: "notifications", name: ["Notificaciones", "Notifications"],
    where: ["Menú → Notificaciones", "Menu → Notifications"],
    instruction: ["Consulta los avisos de tus candidaturas y abre los que requieran una acción. Así puedes ver qué ha cambiado desde tu última visita.", "Check for application updates and open alerts that need your attention. See what changed since your last visit."],
  },
] as const;
