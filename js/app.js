// ==================== STATE & STORAGE MANAGEMENT ====================
const STORAGE_KEYS = {
  USERS: 'dayflow_users_v1',
  SESSION: 'dayflow_session_v1',
  DATA_PREFIX: 'dayflow_data_v1_'
};

let currentUser = null;
let appData = null;
let currentRoutineFilter = 'All';
let currentSummaryPeriod = 'weekly';
let currentNoteFolder = 'All';
let currentNoteViewMode = 'grid';
let currentBinFilter = 'all';
let isSidebarCollapsed = false;

const firebaseConfig = {
  apiKey: 'AIzaSyB4i5k0CB_kI1ZglupSi3TtDMdZfiu-CLo',
  authDomain: 'dayflow-18f4a.firebaseapp.com',
  projectId: 'dayflow-18f4a',
  storageBucket: 'dayflow-18f4a.firebasestorage.app',
  messagingSenderId: '307745845113',
  appId: '1:307745845113:web:c15c816ab26302e18c89a8',
  measurementId: 'G-PQPBV9T843'
};

let firebaseApp = null;
let firebaseAuth = null;
let firebaseDb = null;

function ensureFirebaseInitialized() {
  if (firebaseAuth && firebaseDb) return true;

  try {
    if (!window.firebase) return false;

    firebaseApp = firebase.apps && firebase.apps.length
      ? firebase.app()
      : firebase.initializeApp(firebaseConfig);
    firebaseAuth = firebase.auth(firebaseApp);
    firebaseDb = firebase.firestore(firebaseApp);
    return true;
  } catch (err) {
    console.warn('Firebase could not initialize:', err);
    return false;
  }
}

ensureFirebaseInitialized();

let activeAlarmTask = null;
let activeAlarmIsTimer = false;
let alarmAudioInterval = null;
let triggeredMinuteLog = {};

// Timer State
let timerState = {
  initialSeconds: 25 * 60,
  remainingSeconds: 25 * 60,
  running: false,
  label: 'Focus Session',
  sound: 'chime',
  intervalId: null
};

const SOUND_LABELS = {
  chime: '🎵 Gentle Chime',
  digital: '⏰ Classic Alarm',
  pulse: '⚡ Focus Pulse',
  bell: '🔔 Zen Bell'
};

const DEFAULT_NOTE_FOLDERS = [
  { id: 'Study', name: 'Study', icon: '📚', color: 'blue' },
  { id: 'Projects', name: 'Projects', icon: '💼', color: 'violet' },
  { id: 'Personal', name: 'Personal', icon: '📝', color: 'emerald' },
  { id: 'Lists', name: 'Lists', icon: '🛒', color: 'amber' }
];

const DEFAULT_TIMER_PRESETS = [
  { id: 'tp1', name: 'Pomodoro Study', icon: '🍅', seconds: 25 * 60, sound: 'chime' },
  { id: 'tp2', name: 'Short Break', icon: '☕', seconds: 5 * 60, sound: 'bell' },
  { id: 'tp3', name: 'Deep Work Block', icon: '💻', seconds: 45 * 60, sound: 'pulse' },
  { id: 'tp4', name: 'Quick Stretch', icon: '🧘', seconds: 10 * 60, sound: 'chime' },
  { id: 'tp5', name: 'Workout Interval', icon: '🏋️', seconds: 30 * 60, sound: 'digital' },
  { id: 'tp6', name: 'Power Nap', icon: '😴', seconds: 20 * 60, sound: 'bell' }
];

const FOLDER_BADGE_STYLES = {
  blue: 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-cyan-400 border-blue-200/70 dark:border-blue-800/60',
  violet: 'bg-violet-50 dark:bg-violet-950/60 text-violet-600 dark:text-violet-300 border-violet-200/70 dark:border-violet-800/60',
  emerald: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-300 border-emerald-200/70 dark:border-emerald-800/60',
  amber: 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200/70 dark:border-amber-800/60',
  rose: 'bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300 border-rose-200/70 dark:border-rose-800/60'
};

const FOLDER_CARD_ACCENTS = {
  blue: 'border-t-4 border-t-blue-600',
  violet: 'border-t-4 border-t-violet-500',
  emerald: 'border-t-4 border-t-emerald-500',
  amber: 'border-t-4 border-t-amber-500',
  rose: 'border-t-4 border-t-rose-500'
};

function getDefaultData() {
  return {
    tasks: [
      { id: 't1', title: 'Review lecture notes', time: '08:30', routine: 'Morning', completed: false, alarm: true, notes: 'Focus on HCI usability principles & heuristic evaluation.', snoozeUntil: null },
      { id: 't2', title: 'Submit project outline', time: '13:00', routine: 'Afternoon', completed: false, alarm: true, notes: 'Upload PDF to course portal before 1 PM.', snoozeUntil: null },
      { id: 't3', title: '30-minute workout', time: '18:00', routine: 'Evening', completed: false, alarm: true, notes: 'Cardio + light stretching.', snoozeUntil: null },
      { id: 't4', title: 'Prepare healthy snacks', time: '22:00', routine: 'Evening', completed: false, alarm: false, notes: 'Oats, berries, and yogurt for tomorrow.', snoozeUntil: null }
    ],
    habits: [
      { id: 'h1', title: 'Read 20 pages', current: 12, target: 20, streak: 12, icon: '📖' },
      { id: 'h2', title: 'Drink 8 glasses of water', current: 7, target: 8, streak: 6, icon: '💧' },
      { id: 'h3', title: 'Practice Spanish', current: 15, target: 15, streak: 21, icon: '💬' }
    ],
    noteFolders: JSON.parse(JSON.stringify(DEFAULT_NOTE_FOLDERS)),
    notes: [
      { id: 'n1', title: 'Midterm study plan', folder: 'Study', pinned: true, body: 'Review chapters 4–6, make flashcards, and schedule a practice quiz before Friday.', updatedAt: 'Today, 9:15 AM' },
      { id: 'n2', title: 'Grocery ideas', folder: 'Lists', pinned: false, body: 'Oats, berries, Greek yogurt, spinach, coffee beans, and almonds.', updatedAt: 'Yesterday, 6:40 PM' },
      { id: 'n3', title: 'Project feedback', folder: 'Projects', pinned: false, body: 'Clarify the research question and add one supporting HCI heuristic example.', updatedAt: 'Mon, 2:05 PM' },
      { id: 'n4', title: 'Weekend reflection', folder: 'Personal', pinned: false, body: 'Morning reading habit felt effortless this week. Keep phone in another room until 8 AM.', updatedAt: 'Sun, 8:20 PM' }
    ],
    timerPresets: JSON.parse(JSON.stringify(DEFAULT_TIMER_PRESETS)),
    bin: [],
    preferences: {
      theme: 'light',
      sound: 'chime',
      voice: true,
      defaultSnooze: 5,
      noteViewMode: 'grid',
      sidebarCollapsed: false
    }
  };
}

function getUsers() {
  const raw = localStorage.getItem(STORAGE_KEYS.USERS);
  if (raw) return JSON.parse(raw);
  const demoUsers = [
    {
      email: 'alex@example.com',
      password: 'dayflow123',
      name: 'Alex',
      role: 'Student',
      motto: 'Small wins add up every single day.',
      avatarColor: '#2563eb',
      avatarImage: null,
      avatarEmoji: null
    }
  ];
  localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(demoUsers));
  return demoUsers;
}

function saveUsers(users) {
  localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
}

async function loadUserData(email) {
  const raw = localStorage.getItem(STORAGE_KEYS.DATA_PREFIX + email);
  if (raw) {
    appData = JSON.parse(raw);
  } else {
    appData = getDefaultData();
  }

  if (firebaseDb && firebaseAuth && firebaseAuth.currentUser) {
    try {
      const uid = firebaseAuth.currentUser.uid;
      const snapshot = await firebaseDb.collection('users').doc(uid).collection('app').doc('dayflow').get();
      if (snapshot.exists) {
        appData = snapshot.data().appData;
      } else {
        await saveUserData();
      }
    } catch (err) {
      console.warn('Could not load Firestore data:', err);
    }
  } else {
    saveUserData();
  }

  normalizeLoadedUserData();
}

function normalizeLoadedUserData() {
  if (!appData.noteFolders || appData.noteFolders.length === 0) {
    appData.noteFolders = JSON.parse(JSON.stringify(DEFAULT_NOTE_FOLDERS));
  }
  if (!appData.notes) appData.notes = [];
  appData.notes.forEach(n => {
    if (!n.folder) n.folder = 'Personal';
  });
  if (!appData.tasks) appData.tasks = [];
  if (!appData.habits) appData.habits = [];
  if (!appData.timerPresets) appData.timerPresets = JSON.parse(JSON.stringify(DEFAULT_TIMER_PRESETS));
  if (!appData.bin) appData.bin = [];
  if (appData.preferences) {
    currentNoteViewMode = appData.preferences.noteViewMode || 'grid';
    isSidebarCollapsed = !!appData.preferences.sidebarCollapsed;
  }
}

async function saveUserData() {
  if (!currentUser || !appData) return;
  localStorage.setItem(STORAGE_KEYS.DATA_PREFIX + currentUser.email, JSON.stringify(appData));

  if (firebaseDb && firebaseAuth && firebaseAuth.currentUser) {
    try {
      const uid = firebaseAuth.currentUser.uid;
      await firebaseDb.collection('users').doc(uid).collection('app').doc('dayflow').set({ appData }, { merge: true });
    } catch (err) {
      console.warn('Could not save Firestore data:', err);
    }
  }

  updateNotificationBadges();
}

// ==================== INITIALIZATION & NAVIGATION ====================
window.addEventListener('DOMContentLoaded', () => {
  getUsers();
  initTimerDrumDrag();
  initPwaAndNotifications();

  if (firebaseAuth) {
    firebaseAuth.onAuthStateChanged(async (firebaseUser) => {
      if (firebaseUser) {
        await loginFirebaseUser(firebaseUser);
      } else {
        const savedEmail = localStorage.getItem(STORAGE_KEYS.SESSION);
        const demoUser = savedEmail ? getUsers().find(u => u.email === savedEmail) : null;
        if (demoUser && demoUser.email === 'alex@example.com') {
          await loginSuccess(demoUser);
        } else {
          localStorage.removeItem(STORAGE_KEYS.SESSION);
          showScreen('screen-welcome');
          startClockAndAlarmEngine();
        }
      }
    });
  } else {
    const savedEmail = localStorage.getItem(STORAGE_KEYS.SESSION);
    const user = savedEmail ? getUsers().find(u => u.email === savedEmail) : null;
    if (user) {
      loginSuccess(user);
    } else {
      showScreen('screen-welcome');
      startClockAndAlarmEngine();
    }
  }
});

function showScreen(screenId) {
  ['screen-welcome', 'screen-auth', 'screen-app'].forEach(id => {
    document.getElementById(id).classList.add('hidden');
  });
  document.getElementById(screenId).classList.remove('hidden');
}

function switchAuthMode(mode) {
  const loginForm = document.getElementById('form-login');
  const regForm = document.getElementById('form-register');
  const loginBtn = document.getElementById('tab-login-btn');
  const regBtn = document.getElementById('tab-register-btn');
  document.getElementById('auth-error').classList.add('hidden');

  if (mode === 'login') {
    loginForm.classList.remove('hidden');
    regForm.classList.add('hidden');
    loginBtn.className = 'py-2 text-sm font-semibold rounded-lg bg-white dark:bg-slateDark-800 text-blue-600 dark:text-cyan-400 shadow-sm transition';
    regBtn.className = 'py-2 text-sm font-semibold rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-800 transition';
  } else {
    regForm.classList.remove('hidden');
    loginForm.classList.add('hidden');
    regBtn.className = 'py-2 text-sm font-semibold rounded-lg bg-white dark:bg-slateDark-800 text-blue-600 dark:text-cyan-400 shadow-sm transition';
    loginBtn.className = 'py-2 text-sm font-semibold rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-800 transition';
  }
}

// ==================== COLLAPSIBLE SIDEBAR & NOTIFICATION BADGES ====================
function toggleSidebar() {
  isSidebarCollapsed = !isSidebarCollapsed;
  applySidebarState();
  if (appData && appData.preferences) {
    appData.preferences.sidebarCollapsed = isSidebarCollapsed;
    saveUserData();
  }
}

function applySidebarState() {
  const sidebar = document.getElementById('desktop-sidebar');
  const mainWrapper = document.getElementById('main-content-wrapper');
  const icon = document.getElementById('sidebar-collapse-icon');
  const labels = document.querySelectorAll('.sidebar-label');
  const header = document.getElementById('sidebar-header');
  const collapseBtn = document.getElementById('sidebar-collapse-btn');
  const navBtns = document.querySelectorAll('#desktop-sidebar .nav-btn');

  if (!sidebar || !mainWrapper) return;

  if (isSidebarCollapsed) {
    sidebar.classList.remove('md:w-64');
    sidebar.classList.add('md:w-20', 'sidebar-collapsed');
    mainWrapper.classList.remove('md:pl-64');
    mainWrapper.classList.add('md:pl-20');
    labels.forEach(el => el.classList.add('hidden'));
    navBtns.forEach(btn => btn.classList.add('justify-center'));
    if (header) header.classList.replace('justify-between', 'justify-center');
    if (icon) icon.style.transform = 'rotate(180deg)';
    if (collapseBtn) collapseBtn.title = 'Expand Sidebar';
  } else {
    sidebar.classList.remove('md:w-20', 'sidebar-collapsed');
    sidebar.classList.add('md:w-64');
    mainWrapper.classList.remove('md:pl-20');
    mainWrapper.classList.add('md:pl-64');
    labels.forEach(el => el.classList.remove('hidden'));
    navBtns.forEach(btn => btn.classList.remove('justify-center'));
    if (header) header.classList.replace('justify-center', 'justify-between');
    if (icon) icon.style.transform = 'rotate(0deg)';
    if (collapseBtn) collapseBtn.title = 'Collapse Sidebar';
  }
}

function togglePasswordVisibility(inputId, btn) {
  const input = document.getElementById(inputId);
  if (!input || !btn) return;
  const isPassword = input.type === 'password';
  input.type = isPassword ? 'text' : 'password';

  const eyeOpen = btn.querySelector('.eye-open');
  const eyeClosed = btn.querySelector('.eye-closed');
  if (eyeOpen && eyeClosed) {
    eyeOpen.classList.toggle('hidden', isPassword);
    eyeClosed.classList.toggle('hidden', !isPassword);
  }
  btn.setAttribute('aria-label', isPassword ? 'Hide password' : 'Show password');
  btn.setAttribute('title', isPassword ? 'Hide password' : 'Show password');
}

function updateNotificationBadges() {
  if (!appData) return;
  const pendingTasksCount = appData.tasks.filter(t => !t.completed).length;
  const binCount = (appData.bin || []).length;

  // Sidebar & Mobile Task Notification Count
  const sTaskBadge = document.getElementById('sidebar-task-badge');
  const mTaskBadge = document.getElementById('mobile-task-badge');
  const tasksPill = document.getElementById('tasks-pending-pill');

  if (sTaskBadge) {
    if (pendingTasksCount > 0) {
      sTaskBadge.textContent = pendingTasksCount;
      sTaskBadge.classList.remove('hidden');
    } else {
      sTaskBadge.classList.add('hidden');
    }
  }
  if (mTaskBadge) {
    if (pendingTasksCount > 0) {
      mTaskBadge.textContent = pendingTasksCount;
      mTaskBadge.classList.remove('hidden');
    } else {
      mTaskBadge.classList.add('hidden');
    }
  }
  if (tasksPill) {
    tasksPill.textContent = pendingTasksCount === 0
      ? 'All caught up ✓'
      : `${pendingTasksCount} pending task${pendingTasksCount === 1 ? '' : 's'}`;
  }

  // Bin Badges
  const sBinBadge = document.getElementById('sidebar-bin-badge');
  const mBinBadge = document.getElementById('mobile-bin-badge');
  if (sBinBadge) {
    if (binCount > 0) {
      sBinBadge.textContent = binCount;
      sBinBadge.classList.remove('hidden');
    } else {
      sBinBadge.classList.add('hidden');
    }
  }
  if (mBinBadge) {
    if (binCount > 0) {
      mBinBadge.textContent = binCount;
      mBinBadge.classList.remove('hidden');
    } else {
      mBinBadge.classList.add('hidden');
    }
  }
}

// ==================== AUTHENTICATION ====================
async function handleLogin(e) {
  e.preventDefault();
  const email = document.getElementById('login-email').value.trim().toLowerCase();
  const password = document.getElementById('login-password').value;
  const err = document.getElementById('auth-error');

  if (!firebaseAuth) {
    err.textContent = 'Firebase is unavailable. Try Instant Demo Login.';
    err.classList.remove('hidden');
    return;
  }

  try {
    const credential = await firebaseAuth.signInWithEmailAndPassword(email, password);
    await loginFirebaseUser(credential.user);
  } catch (error) {
    if (error.code === 'auth/invalid-credential' || error.code === 'auth/wrong-password' || error.code === 'auth/user-not-found') {
      err.textContent = 'Invalid email or password.';
    } else if (error.code === 'auth/invalid-email') {
      err.textContent = 'Please enter a valid email address.';
    } else if (error.code === 'auth/operation-not-allowed') {
      err.textContent = 'Email/Password sign-in is not enabled in Firebase.';
    } else if (error.code === 'auth/unauthorized-domain') {
      err.textContent = 'This website domain is not authorized in Firebase Authentication.';
    } else {
      err.textContent = 'Unable to sign in. ' + (error.message || 'Please try again.');
    }
    err.classList.remove('hidden');
  }
}

async function handleRegister(e) {
  e.preventDefault();
  const name = document.getElementById('reg-name').value.trim();
  const email = document.getElementById('reg-email').value.trim().toLowerCase();
  const password = document.getElementById('reg-password').value;
  const role = document.getElementById('reg-role').value;

  if (!firebaseAuth) {
    showToast('Firebase is unavailable. Try Instant Demo Login.');
    return;
  }

  try {
    const credential = await firebaseAuth.createUserWithEmailAndPassword(email, password);
    await credential.user.updateProfile({ displayName: name });

    const profile = {
      email,
      name,
      role,
      motto: 'Stay focused and build daily momentum.',
      avatarColor: '#2563eb',
      avatarImage: null,
      avatarEmoji: null
    };

    await firebaseDb.collection('users').doc(credential.user.uid).set(profile, { merge: true });
    await loginFirebaseUser(credential.user, profile);
    showToast('Welcome to DayFlow, ' + name + '!');
  } catch (error) {
    const err = document.getElementById('auth-error');
    if (error.code === 'auth/email-already-in-use') {
      err.textContent = 'An account with that email already exists. Please sign in.';
    } else if (error.code === 'auth/weak-password') {
      err.textContent = 'Password must be at least 6 characters.';
    } else if (error.code === 'auth/invalid-email') {
      err.textContent = 'Please enter a valid email address.';
    } else if (error.code === 'auth/operation-not-allowed') {
      err.textContent = 'Email/Password sign-in is not enabled in Firebase.';
    } else if (error.code === 'auth/unauthorized-domain') {
      err.textContent = 'This website domain is not authorized in Firebase Authentication.';
    } else if (error.code === 'permission-denied') {
      err.textContent = 'Firebase account created, but Firestore permission was denied. Apply the Firestore rules and try again.';
    } else if (error.code === 'unavailable') {
      err.textContent = 'Firebase is temporarily unavailable. Check your internet connection and try again.';
    } else {
      err.textContent = 'Unable to create account. ' + (error.message || 'Please try again.');
    }
    err.classList.remove('hidden');
  }
}

async function loginFirebaseUser(firebaseUser, knownProfile = null) {
  let profile = knownProfile;
  if (!profile && firebaseDb) {
    try {
      const profileSnapshot = await firebaseDb.collection('users').doc(firebaseUser.uid).get();
      profile = profileSnapshot.exists ? profileSnapshot.data() : null;
    } catch (err) {
      console.warn('Could not load profile:', err);
    }
  }

  const user = {
    email: firebaseUser.email,
    name: profile?.name || firebaseUser.displayName || 'DayFlow User',
    role: profile?.role || 'Student',
    motto: profile?.motto || 'Stay focused and build daily momentum.',
    avatarColor: profile?.avatarColor || '#2563eb',
    avatarImage: profile?.avatarImage || null,
    avatarEmoji: profile?.avatarEmoji || null,
    uid: firebaseUser.uid
  };

  await loginSuccess(user);
}

async function loginSuccess(user) {
  currentUser = user;
  localStorage.setItem(STORAGE_KEYS.SESSION, user.email);
  await loadUserData(user.email);
  applyTheme(appData.preferences.theme || 'light');
  applySidebarState();
  syncProfileUI();
  updateNotificationBadges();
  showScreen('screen-app');
  switchTab('home');
  startClockAndAlarmEngine();
}

async function handleLogout() {
  localStorage.removeItem(STORAGE_KEYS.SESSION);
  if (firebaseAuth && firebaseAuth.currentUser) {
    try { await firebaseAuth.signOut(); } catch (err) {}
  }
  currentUser = null;
  appData = null;
  showScreen('screen-welcome');
  showToast('Logged out successfully.');
}

// ==================== PROFILE & DISPLAY PHOTO CUSTOMIZATION ====================
function renderAvatarElement(el, user) {
  if (!el || !user) return;
  const initial = (user.name || 'U').charAt(0).toUpperCase();
  const color = user.avatarColor || '#2563eb';

  if (user.avatarImage) {
    el.style.backgroundColor = 'transparent';
    el.innerHTML = `<img src="${user.avatarImage}" alt="${escapeHtml(user.name)}" class="w-full h-full object-cover" />`;
  } else if (user.avatarEmoji) {
    el.style.backgroundColor = color;
    el.innerHTML = `<span class="leading-none select-none">${user.avatarEmoji}</span>`;
  } else {
    el.style.backgroundColor = color;
    el.textContent = initial;
  }
}

function handleAvatarUpload(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;

  if (!file.type.startsWith('image/')) {
    showToast('Please select a valid image file.');
    return;
  }

  const reader = new FileReader();
  reader.onload = function(event) {
    const img = new Image();
    img.onload = function() {
      const canvas = document.createElement('canvas');
      const size = 256;
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');

      const minSide = Math.min(img.width, img.height);
      const sx = (img.width - minSide) / 2;
      const sy = (img.height - minSide) / 2;

      ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
      const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.85);

      currentUser.avatarImage = compressedDataUrl;
      currentUser.avatarEmoji = null;
      persistCurrentUser();
      syncProfileUI();
      showToast('Display photo updated!');
    };
    img.src = event.target.result;
  };
  reader.readAsDataURL(file);
  e.target.value = '';
}

function selectPresetAvatar(emoji) {
  if (!currentUser) return;
  currentUser.avatarEmoji = emoji;
  currentUser.avatarImage = null;
  persistCurrentUser();
  syncProfileUI();
  showToast('Avatar updated!');
}

function resetAvatarToInitials() {
  if (!currentUser) return;
  currentUser.avatarImage = null;
  currentUser.avatarEmoji = null;
  persistCurrentUser();
  syncProfileUI();
  showToast('Reverted to initials avatar.');
}

async function persistCurrentUser() {
  if (!currentUser) return;
  const users = getUsers();
  const idx = users.findIndex(u => u.email === currentUser.email);
  if (idx !== -1) {
    users[idx] = currentUser;
    saveUsers(users);
  }

  if (firebaseDb && firebaseAuth && firebaseAuth.currentUser && currentUser.uid) {
    try {
      await firebaseDb.collection('users').doc(firebaseAuth.currentUser.uid).set({
        email: currentUser.email,
        name: currentUser.name,
        role: currentUser.role,
        motto: currentUser.motto,
        avatarColor: currentUser.avatarColor,
        avatarImage: currentUser.avatarImage,
        avatarEmoji: currentUser.avatarEmoji
      }, { merge: true });
    } catch (err) {
      console.warn('Could not save profile:', err);
    }
  }
}

function syncProfileUI() {
  if (!currentUser) return;

  ['sidebar-avatar', 'mobile-avatar', 'profile-avatar-preview'].forEach(id => {
    renderAvatarElement(document.getElementById(id), currentUser);
  });

  const removeBtn = document.getElementById('btn-remove-photo');
  if (removeBtn) {
    if (currentUser.avatarImage || currentUser.avatarEmoji) {
      removeBtn.classList.remove('hidden');
    } else {
      removeBtn.classList.add('hidden');
    }
  }

  document.getElementById('sidebar-username').textContent = currentUser.name;
  document.getElementById('sidebar-email').textContent = currentUser.email;

  document.getElementById('profile-display-name').textContent = currentUser.name;
  document.getElementById('profile-display-email').textContent = currentUser.email;
  document.getElementById('profile-display-role').textContent = currentUser.role || 'Student';

  document.getElementById('edit-profile-name').value = currentUser.name;
  document.getElementById('edit-profile-role').value = currentUser.role || 'Student';
  document.getElementById('edit-profile-motto').value = currentUser.motto || '';

  document.getElementById('pref-sound').value = appData.preferences.sound || 'chime';
  document.getElementById('pref-voice').checked = !!appData.preferences.voice;
  document.getElementById('pref-snooze').value = String(appData.preferences.defaultSnooze || 5);

  updateGreetingHeader();
  updateOsNotificationStatusUI();
  updateAiModeBadge();
}

function setAvatarColor(hex) {
  if (!currentUser) return;
  currentUser.avatarColor = hex;
  currentUser.avatarImage = null;
  persistCurrentUser();
  syncProfileUI();
  showToast('Avatar color updated.');
}

async function saveProfile(e) {
  e.preventDefault();
  currentUser.name = document.getElementById('edit-profile-name').value.trim();
  currentUser.role = document.getElementById('edit-profile-role').value;
  currentUser.motto = document.getElementById('edit-profile-motto').value.trim();

  await persistCurrentUser();
  if (firebaseAuth && firebaseAuth.currentUser && firebaseAuth.currentUser.updateProfile) {
    await firebaseAuth.currentUser.updateProfile({ displayName: currentUser.name });
  }
  syncProfileUI();
  showToast('Profile saved!');
}

function savePreferences() {
  appData.preferences.sound = document.getElementById('pref-sound').value;
  appData.preferences.voice = document.getElementById('pref-voice').checked;
  appData.preferences.defaultSnooze = parseInt(document.getElementById('pref-snooze').value, 10);
  saveUserData();
  showToast('Preferences updated.');
}

// ==================== THEME MANAGEMENT ====================
function toggleTheme() {
  const isDark = document.documentElement.classList.contains('dark');
  setTheme(isDark ? 'light' : 'dark');
}

function setTheme(theme) {
  applyTheme(theme);
  if (appData) {
    appData.preferences.theme = theme;
    saveUserData();
  }
}

function applyTheme(theme) {
  const html = document.documentElement;
  if (theme === 'dark') {
    html.classList.add('dark');
  } else {
    html.classList.remove('dark');
  }
  document.querySelectorAll('.theme-icon-label').forEach(el => {
    el.textContent = theme === 'dark' ? '☀️ Light' : '🌙 Dark';
  });
  const lightBtn = document.getElementById('theme-btn-light');
  const darkBtn = document.getElementById('theme-btn-dark');
  if (lightBtn && darkBtn) {
    lightBtn.className = theme === 'light'
      ? 'px-3 py-1.5 text-xs font-bold rounded-lg bg-white text-blue-600 shadow-xs'
      : 'px-3 py-1.5 text-xs font-bold rounded-lg text-slate-400';
    darkBtn.className = theme === 'dark'
      ? 'px-3 py-1.5 text-xs font-bold rounded-lg bg-slateDark-800 text-cyan-400 shadow-xs'
      : 'px-3 py-1.5 text-xs font-bold rounded-lg text-slate-500';
  }
}

// ==================== TAB NAVIGATION ====================
function switchTab(tabName) {
  ['home', 'tasks', 'timer', 'habits', 'notes', 'summary', 'bin', 'profile'].forEach(t => {
    const el = document.getElementById('view-' + t);
    if (el) el.classList.add('hidden');
  });
  const target = document.getElementById('view-' + tabName);
  if (target) target.classList.remove('hidden');

  document.querySelectorAll('.nav-btn').forEach(btn => {
    const active = btn.getAttribute('data-nav') === tabName;
    if (active) {
      btn.classList.add('bg-blue-50', 'dark:bg-blue-950/60', 'text-blue-600', 'dark:text-cyan-400');
      btn.classList.remove('text-slate-500', 'dark:text-slate-400');
    } else {
      btn.classList.remove('bg-blue-50', 'dark:bg-blue-950/60', 'text-blue-600', 'dark:text-cyan-400');
      btn.classList.add('text-slate-500', 'dark:text-slate-400');
    }
  });

  if (tabName === 'home') renderHome();
  if (tabName === 'tasks'
