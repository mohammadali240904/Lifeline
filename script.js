// ---------- Supabase connection ----------
const SUPABASE_URL = "https://skeukgjggqzvnlhjmdcc.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNrZXVrZ2pnZ3F6dm5saGptZGNjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODI3MTgzNDMsImV4cCI6MjA5ODI5NDM0M30.2N8g1YIOn5EDjK9q1gQ_2Kzh3cMM636F4JNejSEUUnw";
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// In-memory cache of last-fetched data (used for filtering/rendering without re-querying every time)
let donors = [];
let requests = [];

// 90-day eligibility rule
function getEligibility(lastDonationStr){
  if(!lastDonationStr) return {ready:true, text:"Eligible to donate now"};
  const last = new Date(lastDonationStr);
  const today = new Date();
  const diffDays = Math.floor((today - last) / (1000*60*60*24));
  const remaining = 90 - diffDays;
  if(remaining <= 0) return {ready:true, text:"Eligible to donate now"};
  return {ready:false, text:`Eligible again in ${remaining} day${remaining===1?'':'s'}`};
}

// ---------- Data loading from Supabase ----------
async function loadDonors(){
  const { data, error } = await sb.from('donors').select('*').order('created_at', { ascending:false });
  if(error){
    console.error('Error loading donors:', error);
    showToast('Could not load donor list. Please refresh the page.');
    return;
  }
  donors = data.map(d => ({
    id: d.id,
    name: d.name,
    group: d.blood_group,
    city: d.city,
    phone: d.phone,
    lastDonation: d.last_donation,
    available: d.available,
    totalDonations: d.total_donations,
    lat: d.latitude,
    lng: d.longitude,
  }));
  renderDonors();
}

async function loadRequests(){
  const { data, error } = await sb.from('requests').select('*').order('created_at', { ascending:false });
  if(error){
    console.error('Error loading requests:', error);
    showToast('Could not load blood requests. Please refresh the page.');
    return;
  }
  requests = data.map(r => ({
    id: r.id,
    group: r.blood_group,
    patient: r.patient_name,
    city: r.city,
    urgency: r.urgency,
    needBy: r.need_by,
    status: r.status,
    hospital: r.hospital_name,
    lat: r.hospital_lat,
    lng: r.hospital_lng,
    phone: r.contact_phone,
    email: r.contact_email,
    acceptedByName: r.accepted_by_name,
    acceptedByPhone: r.accepted_by_phone,
  }));
  renderRequests();
}

// ---------- View toggle (list/map) ----------
let currentView = 'list';
let donorMapInstance = null;

function setView(view){
  currentView = view;
  document.getElementById('listViewBtn').classList.toggle('active', view === 'list');
  document.getElementById('mapViewBtn').classList.toggle('active', view === 'map');
  document.getElementById('donorGrid').style.display = view === 'list' ? 'grid' : 'none';
  document.getElementById('donorMap').style.display = view === 'map' ? 'block' : 'none';
  if(view === 'map'){
    renderDonorMap();
  }
}

function getFilteredDonors(){
  const group = document.getElementById('filterGroup').value;
  const city = document.getElementById('filterCity').value.trim().toLowerCase();
  return donors.filter(d =>
    (!group || d.group === group) &&
    (!city || (d.city || '').toLowerCase().includes(city))
  );
}

function renderDonorMap(){
  const filtered = getFilteredDonors().filter(d => d.lat && d.lng);

  if(!donorMapInstance){
    donorMapInstance = L.map('donorMap').setView([23.8, 90.4], 7);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors'
    }).addTo(donorMapInstance);
    donorMapInstance._markerLayer = L.layerGroup().addTo(donorMapInstance);
  }
  donorMapInstance._markerLayer.clearLayers();

  filtered.forEach(d => {
    const marker = L.marker([d.lat, d.lng]).addTo(donorMapInstance._markerLayer);
    marker.bindPopup(`
      <div class="map-popup-badge">${d.group}</div>
      <div><strong>${d.name}</strong></div>
      <div>${d.city}</div>
      <div>${d.available ? '🟢 Available' : '🟠 Resting'}</div>
    `);
  });

  setTimeout(() => donorMapInstance.invalidateSize(), 100);
}

// ---------- Hospital map modal ----------
let modalMapInstance = null;

function openHospitalMap(name, lat, lng){
  if(!lat || !lng){
    showToast('No location pin available for this hospital yet.');
    return;
  }
  document.getElementById('modalMapTitle').textContent = name;
  document.getElementById('mapModalOverlay').classList.add('show');
  setTimeout(() => {
    if(!modalMapInstance){
      modalMapInstance = L.map('modalMap').setView([lat, lng], 14);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors'
      }).addTo(modalMapInstance);
      modalMapInstance._hospitalMarker = L.marker([lat, lng]).addTo(modalMapInstance).bindPopup(name).openPopup();
    } else {
      modalMapInstance.setView([lat, lng], 14);
      modalMapInstance._hospitalMarker.setLatLng([lat, lng]).bindPopup(name).openPopup();
    }
    modalMapInstance.invalidateSize();
  }, 50);
}

function closeMapModal(){
  document.getElementById('mapModalOverlay').classList.remove('show');
}

// ---------- Render donors ----------
function renderDonors(){
  const grid = document.getElementById('donorGrid');
  const filtered = getFilteredDonors();
  grid.innerHTML = '';
  if(filtered.length === 0){
    grid.innerHTML = `<div class="empty-state">No donors match that search yet. Try a different blood group or area — or be the first to register.</div>`;
    return;
  }
  filtered.forEach(d => {
    const elig = getEligibility(d.lastDonation);
    const card = document.createElement('div');
    card.className = 'donor-card';
    let badges = '';
    if(d.totalDonations >= 3){
      badges += `<span class="badge-pill streak">🩸 ${d.totalDonations}x Donor</span>`;
    }
    if(d.totalDonations >= 8){
      badges += `<span class="badge-pill">⭐ Top Saver</span>`;
    }
    // A donor only counts as truly "available" if they've marked themselves available
    // AND have actually passed the 90-day eligibility window.
    const reallyAvailable = d.available && elig.ready;
    let statusLabel, statusClass;
    if(!elig.ready){
      statusLabel = 'Not yet eligible';
      statusClass = 'unavailable';
    } else if(d.available){
      statusLabel = 'Available';
      statusClass = 'available';
    } else {
      statusLabel = 'Resting';
      statusClass = 'unavailable';
    }
    card.innerHTML = `
      <div class="donor-top">
        <div class="blood-badge">${d.group}</div>
        <span class="availability ${statusClass}">${statusLabel}</span>
      </div>
      <h3>${d.name}</h3>
      <div class="meta">${d.city}</div>
      <div class="meta">Last donated: ${d.lastDonation || 'Not recorded'}</div>
      ${badges ? `<div class="badge-row">${badges}</div>` : ''}
      <div class="eligible-note ${elig.ready ? 'ready' : 'waiting'}">${elig.ready ? '✓' : '⏳'} ${elig.text}</div>
      <button class="contact-btn" onclick="contactDonor('${d.name.replace(/'/g, "\\'")}', '${d.phone}')" ${reallyAvailable ? '' : 'disabled style="opacity:0.5; cursor:not-allowed;"'}>📞 Call Donor</button>
    `;
    grid.appendChild(card);
  });
}

function contactDonor(name, phone){
  showToast(`Calling ${name}... please be respectful — they're volunteering their time.`);
  window.location.href = `tel:${phone}`;
}

// ---------- Render requests ----------
function renderRequests(){
  const list = document.getElementById('requestList');
  list.innerHTML = '';
  if(requests.length === 0){
    list.innerHTML = `<div class="empty-state">No open requests right now. That's good news.</div>`;
    return;
  }
  requests.forEach((r) => {
    const isCritical = r.urgency === 'Critical';
    const item = document.createElement('div');
    item.className = `request-item ${isCritical ? 'urgent' : ''}`;
    const acceptedInfo = r.status === 'accepted' && r.acceptedByName
      ? `<div class="meta" style="margin-top:4px;">🤝 ${r.acceptedByName} is helping — <a href="tel:${r.acceptedByPhone}" style="color:var(--crimson); font-weight:600;">${r.acceptedByPhone}</a></div>`
      : '';
    item.innerHTML = `
      <div class="req-blood">${r.group}</div>
      <div class="req-info">
        <h3>${r.patient}</h3>
        <div class="meta">${r.city} ${r.needBy ? '· ' + r.needBy : ''}</div>
        <div class="req-map" onclick="openHospitalMap('${r.hospital.replace(/'/g, "\\'")}', ${r.lat || 'null'}, ${r.lng || 'null'})">📍 ${r.hospital}</div>
        ${acceptedInfo}
      </div>
      <div class="req-actions">
        <span class="urgency-tag ${isCritical ? '' : 'moderate'}">${r.urgency}</span>
        <span class="status-pill ${r.status}">${r.status === 'accepted' ? 'Donor Accepted' : 'Pending'}</span>
        ${r.status === 'pending' ? `
          <button class="cta-btn" style="padding:7px 14px; font-size:0.82rem;" onclick="openAcceptModal('${r.id}')">✅ I can help</button>
          <button class="broadcast-btn" onclick="broadcastRequest('${r.id}', this)">📣 Resend Alert</button>
        ` : `
          <button class="broadcast-btn" onclick="cancelAcceptance('${r.id}')">↩️ Can't help anymore</button>
        `}
      </div>
    `;
    list.appendChild(item);
  });
}

let currentAcceptRequestId = null;

function openAcceptModal(requestId){
  currentAcceptRequestId = requestId;
  document.getElementById('acceptModalOverlay').classList.add('show');
}
function closeAcceptModal(){
  document.getElementById('acceptModalOverlay').classList.remove('show');
  currentAcceptRequestId = null;
}

document.getElementById('acceptForm').addEventListener('submit', async function(e){
  e.preventDefault();
  if(!currentAcceptRequestId) return;

  const submitBtn = this.querySelector('.form-submit');
  submitBtn.disabled = true;
  submitBtn.textContent = 'Confirming...';

  const acceptedByName = document.getElementById('acname').value;
  const acceptedByPhone = document.getElementById('acphone').value;

  const { error } = await sb.from('requests').update({
    status: 'accepted',
    accepted_by_name: acceptedByName,
    accepted_by_phone: acceptedByPhone,
  }).eq('id', currentAcceptRequestId);

  submitBtn.disabled = false;
  submitBtn.textContent = 'Confirm & Share Contact';

  if(error){
    console.error('Error accepting request:', error);
    showToast('Something went wrong. Please try again.');
    return;
  }

  showToast('Thank you! The requester is being notified now.');
  this.reset();
  closeAcceptModal();
  await loadRequests();

  // Notify the requester by email that someone is helping
  notifyRequester(currentAcceptRequestId, `Good news — ${acceptedByName} (${acceptedByPhone}) has offered to help with your blood request. Please reach out to confirm.`);
});

async function cancelAcceptance(requestId){
  const confirmCancel = confirm("Are you sure you can no longer help with this request? It will be reopened for other donors.");
  if(!confirmCancel) return;

  const { error } = await sb.from('requests').update({
    status: 'pending',
    accepted_by_name: null,
    accepted_by_phone: null,
  }).eq('id', requestId);

  if(error){
    console.error('Error cancelling acceptance:', error);
    showToast('Something went wrong. Please try again.');
    return;
  }

  showToast('Marked as no longer available. Re-alerting nearby donors and notifying the requester.');
  await loadRequests();

  // Re-alert donors since the request is open again
  const r = requests.find(req => req.id === requestId);
  if(r){
    sb.functions.invoke('notify-donors', { body: { request_id: requestId } });
  }

  // Let the requester know the previous helper backed out
  notifyRequester(requestId, `Unfortunately, the donor who offered to help is no longer available. Your request is open again and we're alerting other nearby donors.`);
}

async function notifyRequester(requestId, message){
  const { error } = await sb.functions.invoke('notify-requester', {
    body: { request_id: requestId, message }
  });
  if(error){
    console.error('Error notifying requester:', error);
    // Silent failure here — the on-screen status update already happened, email is a bonus.
  }
}

async function broadcastRequest(requestId, btn){
  const r = requests.find(req => req.id === requestId);
  if(!r) return;

  btn.disabled = true;
  btn.textContent = '📣 Sending...';

  const { data, error } = await sb.functions.invoke('notify-donors', {
    body: { request_id: requestId }
  });

  if(error){
    console.error('Error sending notifications:', error);
    showToast('Could not send alerts right now. Please try again, or share the request directly.');
    btn.disabled = false;
    btn.textContent = '📣 Notify Nearby Donors';
    return;
  }

  const sentCount = data?.sent ?? 0;
  showToast(sentCount > 0
    ? `Email alert sent to ${sentCount} matching ${r.group} donor${sentCount===1?'':'s'}.`
    : `No registered ${r.group} donors with an email on file yet. Try sharing this request directly too.`
  );
  btn.textContent = '✓ Notified';
}

function openPostRequest(){
  document.getElementById('requestModalOverlay').classList.add('show');
}
function closeRequestModal(){
  document.getElementById('requestModalOverlay').classList.remove('show');
}

function showToast(msg){
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => toast.classList.remove('show'), 5500);
}

function useMyLocation(){
  const status = document.getElementById('locStatus');
  const btn = document.getElementById('locBtn');
  if(!navigator.geolocation){
    status.textContent = "Your browser doesn't support location access. You can still type your area above.";
    status.style.color = '#FF6B6B';
    return;
  }
  btn.disabled = true;
  btn.textContent = '📍 Getting location...';
  status.textContent = '';
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const lat = pos.coords.latitude.toFixed(5);
      const lng = pos.coords.longitude.toFixed(5);
      document.getElementById('flat').value = lat;
      document.getElementById('flng').value = lng;
      status.textContent = `✓ Location captured (${lat}, ${lng}). This helps nearby requests find you faster.`;
      status.style.color = '#7FD99A';
      btn.textContent = '📍 Location saved';
    },
    (err) => {
      status.textContent = "Couldn't get your location — check browser permissions, or just type your area above.";
      status.style.color = '#FF6B6B';
      btn.disabled = false;
      btn.textContent = '📍 Use my current location';
    }
  );
}

// ---------- Donor registration submit ----------
document.getElementById('donorForm').addEventListener('submit', async function(e){
  e.preventDefault();
  const submitBtn = this.querySelector('.form-submit');
  submitBtn.disabled = true;
  submitBtn.textContent = 'Registering...';

  const lat = document.getElementById('flat').value;
  const lng = document.getElementById('flng').value;

  const newDonor = {
    name: document.getElementById('fname').value,
    phone: document.getElementById('fphone').value,
    email: document.getElementById('femail').value,
    blood_group: document.getElementById('fgroup').value,
    city: document.getElementById('fcity').value,
    last_donation: document.getElementById('flast').value || null,
    available: true,
    total_donations: 1,
    latitude: lat ? parseFloat(lat) : null,
    longitude: lng ? parseFloat(lng) : null,
  };

  const { error } = await sb.from('donors').insert(newDonor);

  submitBtn.disabled = false;
  submitBtn.textContent = 'Register as Donor';

  if(error){
    console.error('Error registering donor:', error);
    showToast('Something went wrong saving your profile. Please try again.');
    return;
  }

  showToast('Thanks! You are now registered in the LifeLine donor network.');
  this.reset();
  document.getElementById('locStatus').textContent = '';
  document.getElementById('locBtn').textContent = '📍 Use my current location';
  document.getElementById('locBtn').disabled = false;
  loadDonors();
});

// ---------- Blood request submit ----------
document.getElementById('requestForm').addEventListener('submit', async function(e){
  e.preventDefault();
  const submitBtn = this.querySelector('.form-submit');
  submitBtn.disabled = true;
  submitBtn.textContent = 'Posting...';

  const newRequest = {
    patient_name: document.getElementById('rpatient').value,
    blood_group: document.getElementById('rgroup').value,
    hospital_name: document.getElementById('rhospital').value,
    city: document.getElementById('rcity').value,
    urgency: document.getElementById('rurgency').value,
    contact_phone: document.getElementById('rphone').value,
    contact_email: document.getElementById('remail').value,
    status: 'pending',
  };

  const { error } = await sb.from('requests').insert(newRequest);

  submitBtn.disabled = false;
  submitBtn.textContent = 'Post Request';

  if(error){
    console.error('Error posting request:', error);
    showToast('Something went wrong posting your request. Please try again.');
    return;
  }

  showToast('Your request has been posted. Sending alerts to matching donors...');
  this.reset();
  closeRequestModal();
  await loadRequests();
  document.getElementById('requests').scrollIntoView();

  // Auto-notify matching donors right away — no manual click needed
  const justPosted = requests.find(r =>
    r.patient === newRequest.patient_name && r.hospital === newRequest.hospital_name
  );
  if(justPosted){
    const { data: notifyData, error: notifyError } = await sb.functions.invoke('notify-donors', {
      body: { request_id: justPosted.id }
    });
    if(notifyError){
      console.error('Auto-notify error:', notifyError);
      showToast('Request posted, but automatic alerts could not be sent. Donors can still see it on the site.');
    } else {
      const sentCount = notifyData?.sent ?? 0;
      showToast(sentCount > 0
        ? `Request posted! Alerts sent to ${sentCount} matching donor${sentCount===1?'':'s'}.`
        : `Request posted! No matching donors with email yet — but it's visible on the site now.`
      );
    }
  }
});

// ---------- Init ----------
loadDonors();
loadRequests();