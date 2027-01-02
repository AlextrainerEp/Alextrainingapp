/* ---------- 📚 Biblioteca de ejercicios (solo entrenador) ----------
   Ver, buscar, renombrar, cambiar bloque o vídeo, añadir y borrar ejercicios de la tabla «biblioteca».
   También descargar toda la biblioteca en Excel, cambiar nombres allí y subirla de nuevo.
   Biblioteca 3D basada en TalktoFit 3D Exercises (Mustafa Cihat Aykaş, MIT). */
const BIB_CATS = ["Movilidad", "Estabilidad", "Core", "Tren inferior", "Tren superior", "Saltos", "Potencia", "TRX", "Cardio", "Otros"];

async function tabBiblioteca() {
  let filtroCat = "Todos", filtroTxt = "", soloSinVideo = false, editando = null, pagina = 0;
  const POR_PAG = 60;
  shell(`<div id="tab"><div class="an-panel">
    <h2 class="ent-tit">📚 Biblioteca de ejercicios</h2>
    <p class="muted" style="margin-top:-4px">Cambia el nombre, el bloque o el vídeo de cualquier ejercicio. Lo que cambies aquí es lo que sale al buscar en la planificación. Las sesiones ya hechas no cambian.</p>
    <div class="row" style="gap:8px;flex-wrap:wrap;margin:8px 0">
      <button class="gold" id="bb-nuevo">＋ Añadir ejercicio</button>
      <button class="sec" id="bb-xls">⬇️ Descargar en Excel</button>
      <label class="sec" style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;margin:0">⬆️ Subir Excel con cambios<input type="file" id="bb-up" accept=".xlsx,.xls" hidden></label>
    </div>
    <div id="bb-form"></div>
    <input id="bb-buscar" type="search" placeholder="🔎 Buscar por nombre, músculo o nombre original…" autocomplete="off" style="width:100%">
    <div id="bb-chips" style="margin:8px 0"></div>
    <label style="font-size:14px"><input type="checkbox" id="bb-sinv"> Solo los que no tienen mi vídeo</label>
    <p class="msg" id="bb-m"></p>
    <div id="bb-lista"><p class="muted">Cargando…</p></div>
  </div></div>`);
  navSet('<button id="volver">← Clientes</button><button class="on">📚 Biblioteca</button>');
  $("#volver").onclick = listaClientes;
  const aviso = (t, ok = true) => { const m = $("#bb-m"); m.textContent = t; m.className = "msg " + (ok ? "ok" : "err"); };
  const original = id => (typeof BIB3D !== "undefined" ? BIB3D.find(x => x.id_3d === id) : null);
  await cargarBiblioteca();

  function chips() {
    const cats = ["Todos", ...BIB_CATS];
    $("#bb-chips").innerHTML = cats.map(c => {
      const n = c === "Todos" ? BIB.length : BIB.filter(b => (b.categoria || "Otros") === c).length;
      const on = c === filtroCat;
      return `<button type="button" data-cat="${esc(c)}" style="border:1px solid ${on ? "#c9a227" : "#666"};background:${on ? "#c9a227" : "transparent"};color:${on ? "#111" : "inherit"};border-radius:16px;padding:5px 11px;font-size:13px;margin:0 6px 6px 0;cursor:pointer">${esc(c)} <small>${n}</small></button>`;
    }).join("");
  }
  function filtrados() {
    const pal = norm(filtroTxt).split(/\s+/).filter(Boolean);
    return BIB.filter(b => {
      if (filtroCat !== "Todos" && (b.categoria || "Otros") !== filtroCat) return false;
      if (soloSinVideo && urlVideo(b.video)) return false;
      if (!pal.length) return true;
      const o = original(b.id_3d);
      const t = norm([b.nombre, b.musculos, b.categoria, o && o.nombre, o && (o.alias || []).join(" ")].join(" "));
      return pal.every(w => t.includes(w));
    });
  }
  function filaHTML(b) {
    const o = original(b.id_3d);
    const v = urlVideo(b.video), t = b.id_3d ? url3d({ id3d: b.id_3d, ej: b.nombre }) : "";
    const cambiado = o && o.nombre !== b.nombre ? `<br><small class="muted">Original: ${esc(o.nombre)}</small>` : "";
    return `<div class="bb-fila" style="display:flex;gap:8px;align-items:center;border-bottom:1px solid #444;padding:8px 0;flex-wrap:wrap">
      <div style="flex:1;min-width:200px"><b>${esc(b.nombre)}</b>${cambiado}<br><small class="muted">${esc(b.categoria || "Otros")}${b.musculos ? " · " + esc(b.musculos) : ""}</small></div>
      ${v ? `<a class="vid vmini" href="${esc(v)}" target="_blank" rel="noopener" title="Tu vídeo">▶</a>` : `<span class="vid vid-no vmini" title="Sin vídeo">–</span>`}
      ${t ? `<a class="vid vmini" href="${esc(t)}" target="_blank" rel="noopener" title="Técnica 3D">3D</a>` : ""}
      <button class="sec" data-edit="${esc(b.id)}" style="margin:0;padding:5px 10px">✏️ Editar</button>
    </div>`;
  }
  function pintar() {
    chips();
    const l = filtrados();
    const tot = Math.max(1, Math.ceil(l.length / POR_PAG)); if (pagina >= tot) pagina = tot - 1;
    const trozo = l.slice(pagina * POR_PAG, (pagina + 1) * POR_PAG);
    const pie = tot > 1 ? `<div class="row" style="gap:8px;align-items:center;margin-top:10px"><button class="sec" id="bb-ant" ${pagina ? "" : "disabled"}>‹ Anteriores</button><span class="muted">Página ${pagina + 1} de ${tot}</span><button class="sec" id="bb-sig" ${pagina < tot - 1 ? "" : "disabled"}>Siguientes ›</button></div>` : "";
    $("#bb-lista").innerHTML = `<p class="muted">${l.length} ejercicio${l.length === 1 ? "" : "s"}</p>` + (trozo.map(filaHTML).join("") || `<p class="muted">Nada con ese filtro.</p>`) + pie;
    const a = $("#bb-ant"), s = $("#bb-sig");
    if (a) a.onclick = () => { pagina--; pintar(); scrollTo(0, 0); };
    if (s) s.onclick = () => { pagina++; pintar(); scrollTo(0, 0); };
  }
  function formHTML(b) {
    const o = b && original(b.id_3d);
    return `<div class="card" style="margin:10px 0">
      <h3 style="margin-top:0">${b ? "Editar ejercicio" : "Añadir ejercicio"}</h3>
      <label>Nombre<input id="bf-nom" value="${esc(b ? b.nombre : "")}" maxlength="120"></label>
      ${o ? `<p class="muted" style="margin:2px 0 8px">Nombre original de la biblioteca 3D: ${esc(o.nombre)}</p>` : ""}
      <label>Bloque<select id="bf-cat">${BIB_CATS.map(c => `<option ${((b && b.categoria) || "Otros") === c ? "selected" : ""}>${c}</option>`).join("")}</select></label>
      <label>Enlace de tu vídeo (YouTube…)<input id="bf-vid" type="url" value="${esc(b && b.video ? b.video : "")}" placeholder="Vacío = sin vídeo propio"></label>
      ${b && b.id_3d ? `<p class="muted">🧍 Tiene técnica 3D: <a href="${esc(url3d({ id3d: b.id_3d, ej: b.nombre }))}" target="_blank" rel="noopener">ver</a></p>` : ""}
      <div class="row" style="gap:8px;flex-wrap:wrap">
        <button class="gold" id="bf-ok">Guardar</button><button class="sec" id="bf-no">Cancelar</button>
        ${b && !b.id_3d ? `<button class="sec" id="bf-del" style="margin-left:auto;color:#e57373">🗑 Borrar</button>` : ""}
      </div>
      ${b && b.id_3d ? `<p class="muted" style="font-size:12px">Los ejercicios con 3D no se borran; puedes cambiarles el nombre, el bloque o el vídeo.</p>` : ""}
    </div>`;
  }
  function abrirForm(b) {
    editando = b;
    $("#bb-form").innerHTML = formHTML(b);
    $("#bb-form").scrollIntoView({ behavior: "smooth", block: "start" });
    $("#bf-nom").focus();
    $("#bf-no").onclick = () => { $("#bb-form").innerHTML = ""; editando = null; };
    $("#bf-ok").onclick = async () => {
      const nombre = $("#bf-nom").value.trim(), categoria = $("#bf-cat").value, vid = $("#bf-vid").value.trim();
      const video = vid ? urlVideo(vid) : "";
      if (!nombre) { aviso("Escribe un nombre", false); return; }
      if (vid && !video) { aviso("El enlace del vídeo no parece válido", false); return; }
      const rep = BIB.find(x => claveEj(x.nombre) === claveEj(nombre) && (!b || x.id !== b.id));
      if (rep) { aviso(`Ya hay un ejercicio llamado «${rep.nombre}»`, false); return; }
      try {
        if (b) {
          await db("PATCH", "biblioteca", `?id=eq.${b.id}`, { nombre, categoria, video: video || null });
          Object.assign(b, { nombre, categoria, video: video || null });
          aviso("Guardado: " + nombre);
        } else {
          const r = await db("POST", "biblioteca", "", { nombre, categoria, video: video || null }, "return=representation");
          BIB.push((r && r[0]) || { nombre, categoria, video });
          aviso("Añadido: " + nombre);
        }
        BIB.sort((x, y) => String(x.nombre).localeCompare(String(y.nombre), "es"));
        $("#bb-form").innerHTML = ""; editando = null; pintar();
      } catch (e) { aviso("No se pudo guardar: " + e.message, false); }
    };
    const del = $("#bf-del");
    if (del) del.onclick = async () => {
      if (!confirm(`¿Borrar «${b.nombre}» de tu biblioteca? Las sesiones donde ya está no cambian.`)) return;
      try {
        await db("DELETE", "biblioteca", `?id=eq.${b.id}`);
        BIB = BIB.filter(x => x.id !== b.id);
        $("#bb-form").innerHTML = ""; editando = null; aviso("Borrado: " + b.nombre); pintar();
      } catch (e) { aviso("No se pudo borrar: " + e.message, false); }
    };
  }

  // Excel: descargar toda la biblioteca, cambiar nombres/bloques/vídeos y subirla
  $("#bb-xls").onclick = () => {
    if (typeof XLSX === "undefined") { aviso("No se pudo cargar el módulo de Excel. Recarga la página.", false); return; }
    const filas = BIB.map(b => ({
      "Nombre": b.nombre, "Bloque": b.categoria || "Otros", "Vídeo": b.video || "",
      "Músculos": b.musculos || "", "Nombre original 3D": (original(b.id_3d) || {}).nombre || "",
      "ID 3D": b.id_3d || "", "ID (no tocar)": b.id
    }));
    const ws = XLSX.utils.json_to_sheet(filas);
    ws["!cols"] = [{ wch: 50 }, { wch: 14 }, { wch: 40 }, { wch: 34 }, { wch: 50 }, { wch: 34 }, { wch: 38 }];
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "Biblioteca");
    XLSX.writeFile(wb, "Biblioteca_ejercicios_Alex_Training_Lab.xlsx");
    aviso("Descargado. Cambia Nombre, Bloque o Vídeo y súbelo con «Subir Excel con cambios». No toques la columna ID.");
  };
  $("#bb-up").onchange = async ev => {
    const f = ev.target.files[0]; ev.target.value = ""; if (!f) return;
    try {
      const wb = XLSX.read(await f.arrayBuffer(), { type: "array" });
      const filas = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: "" });
      const porId = new Map(BIB.map(b => [b.id, b]));
      const cambios = [], nuevos = [], errores = [];
      filas.forEach((r, i) => {
        const nombre = String(r["Nombre"] || "").trim(); if (!nombre) return;
        let cat = String(r["Bloque"] || "").trim(); if (!BIB_CATS.includes(cat)) cat = "Otros";
        const vid = String(r["Vídeo"] || "").trim(), video = vid ? urlVideo(vid) : "";
        if (vid && !video) { errores.push(`Fila ${i + 2}: vídeo no válido`); return; }
        const id = String(r["ID (no tocar)"] || "").trim(), b = id && porId.get(id);
        if (b) {
          const d = {};
          if (nombre !== b.nombre) d.nombre = nombre;
          if (cat !== (b.categoria || "Otros")) d.categoria = cat;
          if ((video || null) !== (b.video || null)) d.video = video || null;
          if (Object.keys(d).length) cambios.push([b, d]);
        } else if (!id) nuevos.push({ nombre, categoria: cat, video: video || null });
      });
      if (!cambios.length && !nuevos.length) { aviso(errores.length ? errores.join(" · ") : "No hay cambios en el Excel", !errores.length); return; }
      if (!confirm(`Se van a cambiar ${cambios.length} ejercicio(s) y añadir ${nuevos.length} nuevo(s). ¿Continuar?`)) return;
      aviso("Guardando cambios…");
      let ok = 0;
      for (const [b, d] of cambios) { try { await db("PATCH", "biblioteca", `?id=eq.${b.id}`, d); Object.assign(b, d); ok++; } catch (e) { errores.push(`${b.nombre}: ${e.message}`); } }
      if (nuevos.length) { try { const r = await db("POST", "biblioteca", "", nuevos, "return=representation"); (r || nuevos).forEach(x => BIB.push(x)); ok += nuevos.length; } catch (e) { errores.push("Nuevos: " + e.message); } }
      BIB.sort((x, y) => String(x.nombre).localeCompare(String(y.nombre), "es"));
      pintar();
      aviso(`Listo: ${ok} cambio(s) guardado(s).` + (errores.length ? " Avisos: " + errores.slice(0, 5).join(" · ") : ""), !errores.length);
    } catch (e) { aviso("No se pudo leer el Excel: " + e.message, false); }
  };

  $("#bb-nuevo").onclick = () => abrirForm(null);
  $("#bb-buscar").oninput = e => { filtroTxt = e.target.value; pagina = 0; pintar(); };
  $("#bb-sinv").onchange = e => { soloSinVideo = e.target.checked; pagina = 0; pintar(); };
  $("#bb-chips").onclick = e => { const c = e.target.closest("[data-cat]"); if (c) { filtroCat = c.dataset.cat; pagina = 0; pintar(); } };
  $("#bb-lista").onclick = e => { const x = e.target.closest("[data-edit]"); if (x) abrirForm(BIB.find(b => b.id === x.dataset.edit)); };
  pintar();
}
