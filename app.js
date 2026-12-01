(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const storeKey = 'resq_backend_url';
  let backend = (localStorage.getItem(storeKey) || '').replace(/\/$/, '');
  let incidents = [];
  let resources = [];
  let currentIncidentId = '';
  let currentResult = null;
  let map = null;
  let markerLayer = null;
  let selectedFile = null;
  let toastTimer;

  const api = async (path, options = {}) => {
    if (!backend) throw new Error('Connect your FastAPI backend in Settings before using AI analysis.');
    const response = await fetch(`${backend}${path}`, options);
    const contentType = response.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await response.json() : await response.text();
    if (!response.ok) throw new Error(data?.detail || `Request failed (${response.status}).`);
    return data;
  };
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const pretty = (value) => esc(JSON.stringify(value ?? {}, null, 2));
  const showToast = (message, error = false) => {
    const el = $('toast'); el.textContent = message; el.hidden = false; el.className = error ? 'toast error' : 'toast';
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 5500);
  };
  const setStatus = (state, text) => { const el = $('api-status'); el.className = `status-pill ${state}`; el.textContent = `● ${text}`; };
  const goto = (page) => {
    document.querySelectorAll('.page').forEach((el) => el.classList.toggle('active', el.id === `page-${page}`));
    document.querySelectorAll('.nav-item').forEach((el) => el.classList.toggle('active', el.dataset.page === page));
    const labels = {dashboard:'Command Centre',analysis:'New Analysis',agents:'AI Agent Monitor',map:'Geospatial Intelligence',planner:'Response Planner',history:'Incident History',reports:'Reports & Exports',settings:'Settings'};
    $('page-title').textContent = labels[page] || 'RESQ INTELLIGENCE';
    if (page === 'map') setTimeout(renderMap, 120);
    if (page === 'history') renderIncidents('history-list');
  };
  const incidentLabel = (row) => `${row.name || row.incident_name || 'Incident'} · ${row.disaster_type || 'Unknown'} · ${row.location || row.location_name || 'Location unspecified'}`;

  async function checkBackend() {
    if (!backend) { setStatus('unknown', 'BACKEND URL REQUIRED'); return false; }
    try {
      await api('/health'); setStatus('online', 'API ONLINE');
      await Promise.all([loadIncidents(), loadResources()]); return true;
    } catch (error) { setStatus('offline', 'API OFFLINE'); showToast(error.message, true); return false; }
  }
  async function loadIncidents() {
    incidents = await api('/api/incidents');
    if (!Array.isArray(incidents)) incidents = [];
    renderIncidents('recent-list'); renderIncidents('history-list'); fillIncidentSelects(); updateMetrics();
  }
  async function loadResources() {
    const data = await api('/api/resources'); resources = data.resources || []; renderResources();
  }
  function updateMetrics() {
    $('metric-incidents').textContent = incidents.length;
    let detections = 0, damage = 0, geo = 0;
    incidents.forEach((item) => { if (item.status === 'completed') { /* aggregate counts are retrieved when an incident is opened */ } });
    $('metric-detections').textContent = detections || '—';
    $('metric-damage').textContent = damage || '—';
    $('metric-geo').textContent = geo || '—';
  }
  function renderIncidents(target) {
    const el = $(target); if (!el) return;
    if (!incidents.length) { el.innerHTML = '<div class="empty-state">No incidents have been recorded yet. Start a new image assessment.</div>'; return; }
    el.innerHTML = incidents.map((item) => `<div class="incident-row"><span class="incident-dot"></span><div class="incident-meta"><b>${esc(item.name)}</b><small>${esc(item.disaster_type)} · ${esc(item.location || 'Unspecified')} · ${esc(item.status || 'created')}</small></div><div class="incident-actions"><button class="mini-button" data-open="${esc(item.id)}">Open analysis</button></div></div>`).join('');
  }
  function fillIncidentSelects() {
    ['agent-incident','map-incident','planner-incident','report-incident'].forEach((id) => {
      const el = $(id); if (!el) return; const previous = el.value;
      el.innerHTML = '<option value="">Select incident</option>' + incidents.map((x) => `<option value="${esc(x.id)}">${esc(incidentLabel(x))}</option>`).join('');
      if (incidents.some((x) => x.id === previous)) el.value = previous;
    });
  }
  async function openIncident(id) {
    try {
      const data = await api(`/api/analysis/${encodeURIComponent(id)}`);
      currentIncidentId = id; currentResult = data;
      $('agent-incident').value = id; $('map-incident').value = id; $('planner-incident').value = id; $('report-incident').value = id;
      renderAgentResults(data); renderMap(); updateMetricsFromResult(data); goto('agents');
    } catch (error) { showToast(error.message, true); }
  }
  function updateMetricsFromResult(data) {
    $('metric-detections').textContent = data.detections?.total ?? '—';
    $('metric-damage').textContent = data.damage_assessment?.observations?.length ?? '—';
    $('metric-geo').textContent = data.geospatial?.incident_location ? '1' : '0';
  }
  function renderAgentResults(data) {
    const agents = data.agents || [];
    const names = ['Vision Intelligence','Damage Assessment','Geospatial Intelligence','Emergency Priority','Emergency Response Planner'];
    const statusFor = (name) => agents.find((a) => a.name === name)?.status || 'not_run';
    const descriptions = ['YOLO object classes and bounding boxes','Gemini visual observations and uncertainty','Operator-supplied coordinates and geographic limits','Evidence-aware provisional priority assessment','Verification-first response recommendations'];
    const cards = names.map((name, i) => `<article class="agent-card"><small>AGENT 0${i+1}</small><b>${esc(name)}</b><span class="tag">${esc(statusFor(name).replaceAll('_',' ').toUpperCase())}</span><p class="muted small">${descriptions[i]}</p></article>`).join('');
    const base = backend;
    const annotated = data.annotated_image_url || `/api/incidents/${currentIncidentId}/annotated`;
    $('agent-results').innerHTML = `<div class="agent-grid">${cards}</div><div class="output-grid"><article class="output-card"><h3>Vision intelligence · YOLO</h3><p class="muted small">${Number(data.detections?.total || 0)} object detections. These are pretrained model classes, not flood segmentation or structural damage labels.</p><pre>${pretty({counts:data.detections?.counts || {},detections:data.detections?.detections || []})}</pre><img class="annotated-image" src="${esc(base + annotated)}" alt="YOLO annotated disaster image" onerror="this.hidden=true" /></article><article class="output-card"><h3>Damage assessment · Gemini</h3><pre>${pretty(data.damage_assessment)}</pre></article><article class="output-card"><h3>Geospatial intelligence</h3><pre>${pretty(data.geospatial)}</pre></article><article class="output-card"><h3>Emergency priority</h3><pre>${pretty(data.priority)}</pre></article><article class="output-card"><h3>Response plan</h3><pre>${pretty(data.response_plan)}</pre></article><article class="output-card"><h3>Limitations & verification</h3><pre>${pretty(data.limitations || [])}</pre></article></div>`;
  }
  function renderMap() {
    const id = $('map-incident')?.value || '';
    const incident = incidents.find((x) => x.id === id);
    const lat = incident?.lat, lon = incident?.lon;
    if (!window.L) { $('map-caption').textContent = 'Map library could not load. Check your internet connection.'; return; }
    if (!map) { map = L.map('map').setView([20, 0], 2); L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom:19, attribution:'© OpenStreetMap contributors'}).addTo(map); markerLayer = L.layerGroup().addTo(map); }
    markerLayer.clearLayers();
    if (lat === null || lat === undefined || lon === null || lon === undefined) { map.setView([20,0],2); $('map-caption').textContent = 'No operator-supplied coordinates for this incident. Image pixels are not converted to GPS.'; return; }
    const point = [Number(lat), Number(lon)]; map.setView(point, 12); L.marker(point).addTo(markerLayer).bindPopup(`<b>${esc(incident.name)}</b><br/>Operator-supplied incident point<br/>Accuracy not independently verified`).openPopup();
    $('map-caption').textContent = `Showing operator-supplied point for ${incident.name}. No image-level georeferencing, verified facilities or road network is connected.`;
  }
  function renderResources() {
    const el = $('resource-list'); if (!resources.length) { el.innerHTML = '<div class="empty-state">No resources entered. Add verified local resource records above.</div>'; return; }
    el.innerHTML = resources.map((r) => `<div class="incident-row"><span class="incident-dot"></span><div class="incident-meta"><b>${esc(r.name)}</b><small>${esc(r.resource_type)} · Qty ${esc(r.quantity)} · ${esc(r.availability)}</small></div><small class="muted">${esc(r.id)}</small></div>`).join('');
  }

  document.querySelectorAll('[data-page]').forEach((button) => button.addEventListener('click', () => goto(button.dataset.page)));
  document.querySelectorAll('[data-goto]').forEach((button) => button.addEventListener('click', () => goto(button.dataset.goto)));
  $('settings-shortcut').addEventListener('click', () => goto('settings'));
  document.addEventListener('click', (event) => { const button = event.target.closest('[data-open]'); if (button) openIncident(button.dataset.open); });
  $('backend-url').value = backend;
  $('settings-form').addEventListener('submit', async (event) => { event.preventDefault(); const value = $('backend-url').value.trim().replace(/\/$/,''); if (!/^https:\/\//i.test(value) && !/^http:\/\/localhost/.test(value)) return showToast('Use an HTTPS backend URL (localhost is allowed for local testing).', true); backend = value; localStorage.setItem(storeKey, backend); await checkBackend(); });
  $('clear-backend').addEventListener('click', () => { backend=''; localStorage.removeItem(storeKey); $('backend-url').value=''; setStatus('unknown','BACKEND URL REQUIRED'); showToast('Backend URL cleared from this browser.'); });
  $('refresh-history').addEventListener('click', () => loadIncidents().then(() => showToast('Incident list refreshed.')).catch((e) => showToast(e.message,true)));
  const uploadZone = document.querySelector('.upload-zone');
  uploadZone.addEventListener('dragover', (event) => { event.preventDefault(); uploadZone.classList.add('dragging'); });
  uploadZone.addEventListener('dragleave', () => uploadZone.classList.remove('dragging'));
  uploadZone.addEventListener('drop', (event) => {
    event.preventDefault(); uploadZone.classList.remove('dragging');
    const file = event.dataTransfer.files?.[0];
    if (!file) return;
    const input = $('image-file');
    const transfer = new DataTransfer(); transfer.items.add(file); input.files = transfer.files;
    input.dispatchEvent(new Event('change', {bubbles:true}));
  });
  $('image-file').addEventListener('change', (event) => {
    selectedFile = event.target.files?.[0] || null;
    $('image-preview').hidden = true;
    if (!selectedFile) { $('upload-label').textContent='Choose an image or drop it here'; return; }
    if (!['image/jpeg','image/png'].includes(selectedFile.type)) { selectedFile=null; event.target.value=''; return showToast('Only JPEG and PNG images are accepted.',true); }
    if (selectedFile.size > 12*1024*1024) { selectedFile=null; event.target.value=''; return showToast('Image exceeds the 12 MB limit.',true); }
    $('upload-label').textContent = selectedFile.name;
    const preview = $('image-preview'); preview.src = URL.createObjectURL(selectedFile); preview.hidden=false;
  });
  $('analysis-form').addEventListener('submit', async (event) => {
    event.preventDefault(); if (!selectedFile) return showToast('Choose a JPEG or PNG image first.',true);
    const lat = $('latitude').value.trim(), lon = $('longitude').value.trim();
    if ((lat === '') !== (lon === '')) return showToast('Enter both latitude and longitude, or leave both blank.',true);
    if (lat !== '' && (Number(lat)<-90 || Number(lat)>90 || Number(lon)<-180 || Number(lon)>180)) return showToast('Coordinates are outside valid ranges.',true);
    const button = $('analyse-button'); button.disabled=true; $('analysis-progress').hidden=false;
    try {
      const form = new FormData(); form.append('image',selectedFile); form.append('incident_name',$('incident-name').value.trim()); form.append('disaster_type',$('disaster-type').value); form.append('location_name',$('location-name').value.trim()); if(lat!==''){form.append('latitude',lat);form.append('longitude',lon);}
      const created = await api('/api/incidents',{method:'POST',body:form});
      const result = await api(`/api/analysis/${encodeURIComponent(created.incident_id)}`,{method:'POST'});
      await loadIncidents(); await openIncident(created.incident_id); showToast('Analysis completed. Review all observations before relying on them.');
    } catch(error) { showToast(error.message,true); }
    finally { button.disabled=false; $('analysis-progress').hidden=true; }
  });
  $('agent-incident').addEventListener('change',(e)=>{if(e.target.value)openIncident(e.target.value);});
  $('map-incident').addEventListener('change',renderMap);
  $('planner-incident').addEventListener('change',(e)=>{currentIncidentId=e.target.value;});
  $('report-incident').addEventListener('change',(e)=>{const ok=!!e.target.value;$('export-csv').disabled=!ok;$('export-geojson').disabled=!ok;});
  $('export-csv').addEventListener('click',()=>{const id=$('report-incident').value;if(id)window.open(`${backend}/api/reports/${encodeURIComponent(id)}/csv`,'_blank','noopener,noreferrer');});
  $('export-geojson').addEventListener('click',()=>{const id=$('report-incident').value;if(id)window.open(`${backend}/api/reports/${encodeURIComponent(id)}/geojson`,'_blank','noopener,noreferrer');});
  $('run-simulation').addEventListener('click',async()=>{
    const id=$('planner-incident').value;if(!id)return showToast('Select a completed incident first.',true);
    const lines=(id)=>$(id).value.split('\n').map(x=>x.trim()).filter(Boolean);
    try { const data=await api(`/api/replan/${encodeURIComponent(id)}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({blocked_roads:lines('blocked-roads'),unavailable_resources:lines('unavailable-resources'),additional_note:$('planner-note').value.trim()})});
      $('simulation-result').innerHTML=`<h3>Simulation result</h3><span class="tag">${esc(data.status)}</span><p class="muted">${esc(data.message)}</p><p class="small">Blocked roads entered: ${data.blocked_roads.length} · Unavailable resource IDs: ${data.unavailable_resources.length}</p><h4>Recommendations retained for human review</h4><pre>${pretty(data.recommendations || [])}</pre><p class="muted small">No route optimisation or dispatch was performed. Verify all changes with an authorised local coordinator.</p>`;
    } catch(error){showToast(error.message,true);}
  });
  $('resource-form').addEventListener('submit',async(event)=>{event.preventDefault();try{await api('/api/resources',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:$('resource-name').value.trim(),resource_type:$('resource-type').value.trim(),quantity:Number($('resource-quantity').value),availability:$('resource-availability').value})});event.target.reset();$('resource-quantity').value=1;await loadResources();showToast('Resource record saved. Confirm availability locally.');}catch(error){showToast(error.message,true);}});

  if (backend) checkBackend(); else setStatus('unknown','BACKEND URL REQUIRED');
})();
