(() => {
  "use strict";

  const SUPABASE_URL = "https://eqhcdclyeoapmqtlduwf.supabase.co";
  const ANON_KEY = "sb_publishable_FTwhDZYCF3zf7W9rB7bFwQ_rF9Y7OX_";
  const SESSION_KEY = "kinecheck_admin_session_v1";
  const PAGES_PROJECT_HOST = "kinecheck-comunicacion-clinica.pages.dev";

  const state = { session: null, data: null, recoveryToken: "" };
  const $ = (selector) => document.querySelector(selector);
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);

  function readSession() {
    try { return JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null"); }
    catch { return null; }
  }

  function saveSession(value) {
    state.session = value;
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(value));
    document.dispatchEvent(new Event("kinecheck:admin-session"));
  }

  function clearSession() {
    sessionStorage.removeItem(SESSION_KEY);
    state.session = null;
    document.dispatchEvent(new Event("kinecheck:admin-session"));
  }

  function headers() {
    return {
      apikey: ANON_KEY,
      Authorization: `Bearer ${state.session?.access_token || ""}`,
      "Content-Type": "application/json",
    };
  }

  function formatDate(value) {
    if (!value) return "—";
    try { return new Intl.DateTimeFormat("es-CL", { dateStyle: "short", timeStyle: "short" }).format(new Date(value)); }
    catch { return String(value); }
  }

  function setMessage(message, isError = false) {
    const node = $("#action-message");
    node.textContent = message;
    node.style.background = isError ? "#fff0f0" : "#e9f6f3";
    node.style.color = isError ? "#8b3131" : "#17564f";
    node.hidden = !message;
  }

  function isCloudflarePreview() {
    const hostname = location.hostname.toLowerCase();
    return hostname.endsWith(`.${PAGES_PROJECT_HOST}`) && hostname !== PAGES_PROJECT_HOST;
  }

  function openAcademyIfRequested() {
    if (!isCloudflarePreview()) return false;
    const params = new URLSearchParams(location.search);
    if (!params.has("academy") && !params.has("academy_recovery")) return false;
    location.replace("/admin/academy/");
    return true;
  }

  function beginRecovery() {
    if (!isCloudflarePreview()) return false;
    const params = new URLSearchParams(location.hash.replace(/^#/, ""));
    const token = params.get("access_token") || "";
    if (params.get("type") !== "recovery" || !token) return false;
    state.recoveryToken = token;
    history.replaceState(null, "", `${location.pathname}${location.search}`);
    clearSession();
    $("#login-view").hidden = true;
    $("#dashboard-view").hidden = true;
    $("#recovery-view").hidden = false;
    return true;
  }

  async function updateRecoveredPassword(password) {
    const response = await fetch("/api/admin-preview-password", {
      method: "POST",
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${state.recoveryToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ password }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data?.message || "No fue posible actualizar la contraseña.");
    return data;
  }

  async function login(email, password) {
    // Preview uses a same-origin Pages Function because mobile WebKit can reject
    // the otherwise valid cross-origin Auth hop. The function authenticates with
    // Supabase and proves owner authorization before returning a session.
    // Production keeps its existing platform-login path unchanged.
    const preview = isCloudflarePreview();
    const endpoint = preview
      ? "/api/admin-preview-login"
      : `${SUPABASE_URL}/functions/v1/platform-login`;
    const response = await fetch(endpoint, {
      method: "POST",
      cache: "no-store",
      headers: preview
        ? { "Content-Type": "application/json" }
        : { apikey: ANON_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data?.error_description || data?.message || "No fue posible ingresar.");
    saveSession(data);
  }

  async function fetchStatus() {
    const preview = isCloudflarePreview();
    const response = await fetch(preview ? "/api/admin-preview-automation" : `${SUPABASE_URL}/functions/v1/automation-status`, {
      method: "POST",
      cache: "no-store",
      headers: preview
        ? { Authorization: `Bearer ${state.session?.access_token || ""}`, "Content-Type": "application/json" }
        : headers(),
      body: preview ? JSON.stringify({ operation: "status" }) : "{}",
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data?.message || "No fue posible cargar el panel.");
    state.data = data;
    return data;
  }

  async function runAction(action, extra = {}) {
    const preview = isCloudflarePreview();
    const payload = { action, ...extra };
    const response = await fetch(preview ? "/api/admin-preview-automation" : `${SUPABASE_URL}/functions/v1/automation-control`, {
      method: "POST",
      cache: "no-store",
      headers: preview
        ? { Authorization: `Bearer ${state.session?.access_token || ""}`, "Content-Type": "application/json" }
        : headers(),
      body: JSON.stringify(preview ? { operation: "control", payload } : payload),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data?.message || "No fue posible ejecutar la acción.");
    return data;
  }

  function renderMetrics(data) {
    const metrics = data.metrics?.payload || {};
    const cards = [
      ["Visitas públicas hoy", metrics.public_page_views ?? 0],
      ["Vistas de productos", metrics.product_views ?? 0],
      ["Inicios de checkout", metrics.checkout_starts ?? 0],
      ["Aperturas Academy", metrics.academy_opens ?? 0],
      ["Aperturas de cursos", metrics.course_opens ?? 0],
      ["Compras comerciales aprobadas hoy", metrics.commercial_purchase_approvals_today ?? "—"],
      ["Revocaciones comerciales hoy", metrics.commercial_revocation_events_today ?? "—"],
      ["Postulaciones beta hoy", metrics.beta_submissions_today ?? 0],
      ["Soporte creado hoy", metrics.support_submissions_today ?? 0],
      ["Licencias activas", metrics.active_licenses ?? 0],
      ["Vencen en 30 días", metrics.expiring_30_days ?? 0],
      ["Soporte abierto", metrics.open_support ?? data.supportRequests.length],
      ["Beta nuevas", metrics.beta_new ?? data.betaApplications.length],
      ["Incidencias", metrics.open_reconciliation_issues ?? data.reconciliationIssues.length],
      ["Correos en cola", data.queuedOutbox ?? 0],
      ["Avisos sin leer", data.unreadNotifications ?? 0],
      ["Aceptaciones legales", data.legalAcceptances ?? 0],
      ["Compras comerciales activas", metrics.commercial_active_purchases ?? "—"],
      ["Compras comerciales revocadas", metrics.commercial_revoked_purchases ?? "—"],
      ["Compras QA activas", metrics.qa_active_purchases ?? "—"],
      ["Compras QA revocadas", metrics.qa_revoked_purchases ?? "—"],
      ["Compras sin clasificar", metrics.unclassified_purchases ?? "—"],
      ["Compras totales (incluye QA)", metrics.active_purchases ?? 0],
      ["Beta alta prioridad", metrics.beta_high_score ?? 0],
      ["Soporte urgente", metrics.urgent_support ?? 0],
    ];
    $("#metric-grid").innerHTML = cards.map(([label, value]) => `<article class="metric"><small>${escapeHtml(label)}</small><strong>${escapeHtml(value)}</strong></article>`).join("");
  }

  function renderEngagement(data) {
    const safe = data || {};
    const cards = [
      ["Visitas certificación", safe.certificationViews ?? 0],
      ["Interés en curso", safe.certificationInterests ?? 0],
      ["Solicitudes enviadas", safe.certificationRequestsSent ?? 0],
      ["Solicitudes con error", safe.certificationRequestFailures ?? 0],
      ["Clics en correo", safe.emailClicks ?? 0],
      ["Clics del ecosistema", safe.ecosystemClicks ?? 0],
      ["Sesiones aproximadas", safe.approximateUniqueSessions ?? 0],
    ];
    $("#engagement-metrics").innerHTML = cards.map(([label, value]) =>
      `<article class="metric"><small>${escapeHtml(label)}</small><strong>${escapeHtml(value)}</strong></article>`
    ).join("");
    const renderList = (selector, rows, empty) => {
      const items = Array.isArray(rows) ? rows : [];
      $(selector).innerHTML = items.length
        ? items.map((row) => `<li><span>${escapeHtml(row.label)}</span><strong>${escapeHtml(row.total)}</strong></li>`).join("")
        : `<li class="muted">${escapeHtml(empty)}</li>`;
    };
    renderList("#certification-interest-courses", safe.interestsByCourse, "Sin intereses por curso registrados.");
    renderList("#certification-request-courses", safe.requestsByCourse, "Sin solicitudes enviadas registradas.");
    renderList("#ecosystem-destinations", safe.clicksByDestination, "Sin clics registrados.");
  }

  function renderAnalytics(data, metricsPayload = {}) {
    const safe = data || {};
    const cards = [
      ["Biblioteca · vistas", safe.freeLibraryPageViews ?? 0],
      ["Biblioteca · sesiones", safe.freeLibrarySessions ?? 0],
      ["Recursos abiertos", safe.freeResourceOpens ?? 0],
      ["Descargas eBook", safe.ebookDownloads ?? 0],
      ["Biblioteca → ecosistema", safe.ecosystemFromLibrary ?? 0],
      ["Sesiones Academy", safe.academySessions ?? 0],
      ["Aperturas de cursos", safe.courseOpens ?? 0],
      ["Clics comprar", safe.buyClicks ?? 0],
      ["Inicios checkout", safe.checkoutStarts ?? 0],
      ["Salidas a Hotmart", safe.hotmartOutbounds ?? 0],
      ["Compras comerciales activas", metricsPayload.commercial_active_purchases ?? 0],
      ["Compras comerciales aprobadas hoy", metricsPayload.commercial_purchase_approvals_today ?? 0],
    ];
    $("#analytics-metrics").innerHTML = cards.map(([label, value]) =>
      `<article class="metric"><small>${escapeHtml(label)}</small><strong>${escapeHtml(value)}</strong></article>`
    ).join("");
    const list = (selector, rows, empty) => {
      const items = Array.isArray(rows) ? rows : [];
      $(selector).innerHTML = items.length
        ? items.map((row) => `<li><span>${escapeHtml(row.label)}</span><strong>${escapeHtml(row.total)}</strong></li>`).join("")
        : `<li class="muted">${escapeHtml(empty)}</li>`;
    };
    list("#analytics-resources", safe.resourcesByName, "Sin aperturas registradas.");
    list("#analytics-learners", safe.learnersByCourse, "Sin actividad de aprendizaje registrada.");
  }

  function renderLibraryIntelligence(engagement = {}, metrics = {}) {
    const known = (value) => value === undefined || value === null ? "Sin dato" : value;
    const cards = [
      ["Visitas biblioteca gratuita", known(engagement.freeLibraryPageViews)],
      ["Sesiones biblioteca", known(engagement.freeLibrarySessions)],
      ["Aperturas de recursos", known(engagement.freeResourceOpens)],
      ["Descargas eBook registradas", known(engagement.ebookDownloads)],
      ["Biblioteca → ecosistema", known(engagement.ecosystemFromLibrary)],
      ["Clics de compra", known(engagement.buyClicks)],
      ["Inicios checkout", known(engagement.checkoutStarts)],
      ["Salidas Hotmart", known(engagement.hotmartOutbounds)],
      ["Compras comerciales activas", known(metrics.commercial_active_purchases)],
      ["Compras aprobadas hoy", known(metrics.commercial_purchase_approvals_today)],
      ["Aperturas de infografías", known(engagement.infographicOpens)],
      ["Intenciones guardar PDF", known(engagement.infographicPdfExportIntents)],
      ["Cambios entre bibliotecas", known(engagement.librarySwitches)],
    ];
    $("#library-intelligence-cards").innerHTML = cards.map(([label, value]) =>
      `<article class="metric"><small>${escapeHtml(label)}</small><strong>${escapeHtml(value)}</strong></article>`
    ).join("");
    const list = (selector, rows, fallback) => {
      const items = Array.isArray(rows) ? rows : [];
      $(selector).innerHTML = items.length
        ? items.map(row => `<li><span>${escapeHtml(row.label)}</span><strong>${escapeHtml(row.total)}</strong></li>`).join("")
        : `<li class="muted">${escapeHtml(fallback)}</li>`;
    };
    list("#library-intelligence-resources", engagement.resourcesByName, "El servicio aún no entrega un desglose por recurso.");
    list("#library-intelligence-paths", engagement.clicksByDestination, "Sin destinos desglosados.");
    $("#library-intelligence-note").textContent =
      "Las cifras corresponden a los datos agregados entregados por automation-status. 'Sin dato' significa que el backend todavía no expone ese indicador, no que el valor sea cero. Los clics hacia Hotmart no son compras confirmadas; las descargas por impresión tampoco prueban que el PDF se haya guardado. Periodo habitual del embudo: últimos 30 días.";
  }

  async function loadCertificationRequests() {
    const list = $("#certification-requests");
    if (!list) return;
    try {
      const response = await fetch("/api/certificacion-solicitudes", {
        method: "GET", cache: "no-store",
        headers: { Authorization: `Bearer ${state.session?.access_token || ""}` },
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || "No fue posible cargar las solicitudes.");
      const requests = Array.isArray(result.requests) ? result.requests : [];
      $("#certification-requests-count").textContent = `${result.total || requests.length} registros · hasta 90 días`;
      list.innerHTML = requests.length ? requests.map((item) => `
        <article class="item-card">
          <div class="item-heading"><strong>${escapeHtml(item.nombre)}</strong><small>${escapeHtml(formatDate(item.fecha))}</small></div>
          <p><a href="mailto:${encodeURIComponent(item.email)}">${escapeHtml(item.email)}</a></p>
          <p>Curso: <strong>${escapeHtml(item.curso)}</strong></p>
          <p>Tema: <strong>${escapeHtml(item.tema || "Otra consulta")}</strong></p>
          ${item.consulta ? `<p>Consulta: ${escapeHtml(item.consulta)}</p>` : ""}
        </article>`).join("") : '<p class="muted">No hay solicitudes guardadas durante el periodo de retención.</p>';
    } catch (error) {
      list.innerHTML = `<p class="error">${escapeHtml(error.message || "No fue posible cargar las solicitudes.")}</p>`;
    }
  }

  function renderRuns(data) {
    const rows = data.automationRuns || [];
    $("#runs-body").innerHTML = rows.length ? rows.map((run) => `
      <tr>
        <td><strong>${escapeHtml(run.job_name)}</strong><br><small>${escapeHtml(run.source)}</small></td>
        <td>${escapeHtml(formatDate(run.started_at))}</td>
        <td><span class="status ${escapeHtml(run.status)}">${escapeHtml(run.status)}</span></td>
        <td><small>${escapeHtml(run.error_message || JSON.stringify(run.metrics || {}).slice(0, 180))}</small></td>
      </tr>`).join("") : `<tr><td colspan="4" class="empty">Aún no existen ejecuciones registradas.</td></tr>`;
  }

  function supportOptions(current) {
    return ["open","in_progress","waiting_user","resolved","closed","spam"].map((value) => `<option value="${value}" ${value === current ? "selected" : ""}>${value}</option>`).join("");
  }

  function betaOptions(current) {
    return ["new","shortlisted","invited","active","completed","declined"].map((value) => `<option value="${value}" ${value === current ? "selected" : ""}>${value}</option>`).join("");
  }

  function renderSupport(data) {
    const rows = data.supportRequests || [];
    $("#support-list").innerHTML = rows.length ? rows.map((item) => `
      <article class="item">
        <div class="item-head"><strong>${escapeHtml(item.category)} · ${escapeHtml(item.product_slug || "general")}</strong><span class="status ${item.priority === "urgent" ? "failed" : item.priority === "high" ? "warning" : ""}">${escapeHtml(item.priority)}</span></div>
        <p>${escapeHtml(item.email)}<br>${escapeHtml(item.automated_diagnosis?.initialMessage || item.automated_diagnosis?.code || "Sin diagnóstico")}</p>
        <small>${escapeHtml(formatDate(item.created_at))}</small><br>
        <select data-support-id="${escapeHtml(item.id)}">${supportOptions(item.status)}</select>
      </article>`).join("") : `<div class="empty">No hay solicitudes abiertas.</div>`;
  }

  function renderBeta(data) {
    const rows = data.betaApplications || [];
    $("#beta-list").innerHTML = rows.length ? rows.map((item) => `
      <article class="item">
        <div class="item-head"><strong>${escapeHtml(item.full_name)}</strong><span class="status ${item.triage_band === "high" ? "" : item.triage_band === "medium" ? "warning" : ""}">${escapeHtml(item.triage_band)} · ${escapeHtml(item.triage_score)}</span></div>
        <p>${escapeHtml(item.email)}<br>${escapeHtml(item.role)} · ${escapeHtml(item.product_interest)} · ${escapeHtml(item.device)}</p>
        <select data-beta-id="${escapeHtml(item.id)}">${betaOptions(item.status)}</select>
      </article>`).join("") : `<div class="empty">No hay postulaciones activas.</div>`;
  }

  function renderIssues(data) {
    const rows = data.reconciliationIssues || [];
    $("#issues-list").innerHTML = rows.length ? rows.map((item) => `
      <article class="item">
        <div class="item-head"><strong>${escapeHtml(item.issue_type)}</strong><span class="status ${item.severity === "critical" ? "failed" : item.severity === "high" ? "warning" : ""}">${escapeHtml(item.severity)}</span></div>
        <p>${escapeHtml(item.course_slug || "Sin curso")} · ${escapeHtml(item.transaction_id || "Sin transacción")}</p>
        <small>Última detección: ${escapeHtml(formatDate(item.last_seen_at))}</small>
      </article>`).join("") : `<div class="empty">No hay incidencias abiertas.</div>`;
  }

  function renderRestore(data) {
    const item = data.latestRestore;
    $("#restore-card").innerHTML = item ? `<strong>${escapeHtml(item.status.toUpperCase())}</strong><p>Prueba #${escapeHtml(item.id)} · ${escapeHtml(item.scope)}</p><small>${escapeHtml(formatDate(item.created_at))}</small>` : `<div class="empty">Aún no hay evidencia de restauración.</div>`;
  }

  function bindRowControls() {
    document.querySelectorAll("[data-support-id]").forEach((select) => select.addEventListener("change", async () => {
      try {
        await runAction("support_status", { id: select.dataset.supportId, status: select.value });
        setMessage("Estado de soporte actualizado.");
        await loadDashboard();
      } catch (error) { setMessage(error.message, true); }
    }));
    document.querySelectorAll("[data-beta-id]").forEach((select) => select.addEventListener("change", async () => {
      try {
        await runAction("beta_status", { id: select.dataset.betaId, status: select.value });
        setMessage("Estado beta actualizado.");
        await loadDashboard();
      } catch (error) { setMessage(error.message, true); }
    }));
  }

  async function render(data) {
    $("#admin-account").textContent = data.email;
    $("#generated-at").textContent = `Actualizado: ${formatDate(data.generatedAt)}`;
    renderMetrics(data);
    renderEngagement(data.engagement);
    renderAnalytics(data.engagement, data.metrics?.payload || {});
    renderLibraryIntelligence(data.engagement, data.metrics?.payload || {});
    renderRuns(data);
    renderSupport(data);
    renderBeta(data);
    renderIssues(data);
    renderRestore(data);
    await loadCertificationRequests();
    bindRowControls();
  }

  async function loadDashboard() {
    const data = await fetchStatus();
    $("#login-view").hidden = true;
    $("#dashboard-view").hidden = false;
    await render(data);
  }

  $("#admin-login")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = $("#admin-login-button");
    const message = $("#admin-login-message");
    message.hidden = true;
    button.disabled = true;
    button.textContent = "Verificando…";
    try {
      await login($("#admin-email").value.trim().toLowerCase(), $("#admin-password").value);
      if (openAcademyIfRequested()) return;
      await loadDashboard();
    } catch (error) {
      clearSession();
      message.textContent = error.message;
      message.hidden = false;
    } finally {
      $("#admin-password").value = "";
      button.disabled = false;
      button.textContent = "Ingresar";
    }
  });

  $("#admin-recovery")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const password = $("#admin-new-password").value;
    const confirmation = $("#admin-confirm-password").value;
    const button = $("#admin-recovery-button");
    const message = $("#admin-recovery-message");
    message.hidden = true;
    if (password !== confirmation) {
      message.textContent = "Las contraseñas no coinciden.";
      message.hidden = false;
      return;
    }
    button.disabled = true;
    button.textContent = "Verificando…";
    try {
      const result = await updateRecoveredPassword(password);
      if (result?.project !== "staging" || !result?.session?.access_token) {
        throw new Error("Staging no confirmó la nueva sesión de propietario.");
      }
      saveSession(result.session);
      state.recoveryToken = "";
      $("#admin-new-password").value = "";
      $("#admin-confirm-password").value = "";
      $("#recovery-view").hidden = true;
      if (openAcademyIfRequested()) return;
      await loadDashboard();
      setMessage("Contraseña actualizada. Acceso de propietario validado en KineCheck Staging.");
    } catch (error) {
      message.textContent = error.message;
      message.hidden = false;
    } finally {
      button.disabled = false;
      button.textContent = "Actualizar contraseña";
    }
  });

  document.querySelectorAll("[data-action]").forEach((button) => button.addEventListener("click", async () => {
    const action = button.dataset.action;
    button.disabled = true;
    setMessage("Ejecutando proceso…");
    try {
      await runAction(action);
      setMessage("Proceso completado correctamente.");
      await loadDashboard();
    } catch (error) {
      setMessage(error.message, true);
    } finally {
      button.disabled = false;
    }
  }));

  $("#refresh-button")?.addEventListener("click", () => loadDashboard().catch((error) => setMessage(error.message, true)));
  $("#logout-button")?.addEventListener("click", () => { clearSession(); location.reload(); });

  if (!beginRecovery()) {
    state.session = readSession();
    if (state.session?.access_token && !openAcademyIfRequested()) loadDashboard().catch(() => clearSession());
  }
})();
