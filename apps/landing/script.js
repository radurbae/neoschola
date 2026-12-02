window.NEOSCHOLA_CONFIG = {
  // Ganti dengan URL domain deployment web app NeoSchola
  demoUrl: "https://app.neoschola.floc.site",
  // Ganti nomor WhatsApp admin resmi sekolah/penjualan (format internasional tanpa tanda +)
  whatsappNumber: "6285791702218",
  // Alamat email korespondensi resmi
  contactEmail: "floccreativeid@gmail.com"
};

var DEMO_CHILDREN = {
  raka: {
    name: "Raka Pratama",
    classGrade: "Kelas 4A",
    attendanceStatus: "Hadir Tepat Waktu",
    attendanceDetail: "Presensi masuk pukul 06.48 WIB",
    attendanceSub: "Tercatat oleh Wali Kelas 4A",
    taskStatus: "PR Matematika",
    taskDetail: "Batas pengumpulan besok pukul 12.00",
    taskSub: "Bab 4: Pecahan Desimal",
    sppStatus: "Lunas",
    sppDetail: "SPP November 2026",
    sppSub: "Kuitansi digital KW-202611-0042",
    trendVal: "21/22 Hari",
    trendSub: "Raka Pratama, 1 izin sakit tercatat bulan ini",
    trendBars: [78, 92, 85, 64, 94, 88, 96]
  },
  nadia: {
    name: "Nadia Putri",
    classGrade: "Kelas 2B",
    attendanceStatus: "Izin Sakit Terverifikasi",
    attendanceDetail: "Keterangan izin sakit tercatat wali murid",
    attendanceSub: "Disetujui Wali Kelas 2B",
    taskStatus: "Gambar Tematik",
    taskDetail: "Tema Lingkungan Bersih",
    taskSub: "Batas pengumpulan Jumat depan",
    sppStatus: "Menunggu Verifikasi",
    sppDetail: "SPP November 2026",
    sppSub: "Referensi transfer dikirim 22 Nov",
    trendVal: "19/22 Hari",
    trendSub: "Nadia Putri, izin sakit hari ini sedang ditinjau",
    trendBars: [84, 76, 90, 68, 82, 74, 86]
  }
};

document.addEventListener("DOMContentLoaded", function () {
  initLiveClipboardFeedback();
  initHeaderState();
  initMobileDrawer();
  initChildSwitcher();
  initMotionVideo();
  initRoleTabs();
  initPricingBilling();
  initCostComparison();
  initPlanPrefill();
  initLeadForm();
  initCopyButtons();
  initDemoLinks();
  initScrollReveal();
});

function initHeaderState() {
  var header = document.querySelector(".header");
  if (!header) return;

  var isScrolled = false;

  function onScrollHeader() {
    var nextScrolled = window.scrollY > 12;
    if (nextScrolled !== isScrolled) {
      isScrolled = nextScrolled;
      header.classList.toggle("is-scrolled", isScrolled);
    }
  }

  onScrollHeader();
  window.addEventListener("scroll", onScrollHeader, { passive: true });

  var sections = document.querySelectorAll("main section[id]");
  var navLinks = document.querySelectorAll(".nav-link, .nav-mobile-link");
  if (!sections.length || !navLinks.length) return;

  function setActiveNav(sectionId) {
    var targetHash = sectionId && sectionId !== "hero" ? "#" + sectionId : "";
    for (var i = 0; i < navLinks.length; i++) {
      var href = navLinks[i].getAttribute("href") || "";
      if (targetHash && href === targetHash) {
        navLinks[i].classList.add("is-active");
        navLinks[i].setAttribute("aria-current", "location");
      } else {
        navLinks[i].classList.remove("is-active");
        navLinks[i].removeAttribute("aria-current");
      }
    }
  }

  if (window.scrollY < 160) {
    setActiveNav("hero");
  }

  if (!("IntersectionObserver" in window)) return;

  var navObserver = new IntersectionObserver(function (entries) {
    for (var i = 0; i < entries.length; i++) {
      if (entries[i].isIntersecting) {
        setActiveNav(entries[i].target.id);
      }
    }
  }, {
    rootMargin: "-20% 0px -55% 0px",
    threshold: 0
  });

  for (var j = 0; j < sections.length; j++) {
    navObserver.observe(sections[j]);
  }
}

function initLiveClipboardFeedback() {
  if (!document.getElementById("clipboard-live-region")) {
    var liveRegion = document.createElement("div");
    liveRegion.id = "clipboard-live-region";
    liveRegion.className = "sr-only";
    liveRegion.setAttribute("aria-live", "polite");
    document.body.appendChild(liveRegion);
  }
}

function announceToScreenReader(message) {
  var region = document.getElementById("clipboard-live-region");
  if (region) {
    region.textContent = "";
    setTimeout(function () {
      region.textContent = message;
    }, 50);
  }
}

function initMobileDrawer() {
  var btnHamburger = document.getElementById("btn-hamburger");
  var drawer = document.getElementById("mobile-drawer");
  if (!btnHamburger || !drawer) return;

  function toggleDrawer(open) {
    var willOpen = typeof open === "boolean" ? open : !drawer.classList.contains("is-open");
    if (willOpen) {
      drawer.classList.add("is-open");
      btnHamburger.setAttribute("aria-expanded", "true");
    } else {
      drawer.classList.remove("is-open");
      btnHamburger.setAttribute("aria-expanded", "false");
    }
  }

  btnHamburger.addEventListener("click", function () {
    toggleDrawer();
  });

  var mobileLinks = drawer.querySelectorAll("a");
  for (var i = 0; i < mobileLinks.length; i++) {
    mobileLinks[i].addEventListener("click", function () {
      toggleDrawer(false);
    });
  }

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && drawer.classList.contains("is-open")) {
      toggleDrawer(false);
      btnHamburger.focus();
    }
  });

  var header = document.querySelector(".header");
  document.addEventListener("click", function (e) {
    if (drawer.classList.contains("is-open") && header && !header.contains(e.target)) {
      toggleDrawer(false);
    }
  });
}

function initChildSwitcher() {
  var tabs = document.querySelectorAll(".child-tab");
  var cardPresensi = document.getElementById("hero-card-presensi");
  var presensiStatus = document.getElementById("hero-presensi-status");
  var presensiDetail = document.getElementById("hero-presensi-detail");
  var presensiSub = document.getElementById("hero-presensi-sub");

  var cardTugas = document.getElementById("hero-card-tugas");
  var tugasStatus = document.getElementById("hero-tugas-status");
  var tugasDetail = document.getElementById("hero-tugas-detail");
  var tugasSub = document.getElementById("hero-tugas-sub");

  var cardSpp = document.getElementById("hero-card-spp");
  var sppStatus = document.getElementById("hero-spp-status");
  var sppDetail = document.getElementById("hero-spp-detail");
  var sppSub = document.getElementById("hero-spp-sub");

  var trendCard = document.querySelector(".preview-trend-card");
  var trendVal = document.getElementById("hero-trend-val");
  var trendSub = document.getElementById("hero-trend-sub");
  var trendBarsWrap = document.getElementById("hero-trend-bars");

  if (!tabs.length || !presensiStatus) return;

  function triggerSwitchMotion(el) {
    if (!el) return;
    el.classList.remove("is-switching");
    void el.offsetWidth;
    el.classList.add("is-switching");
  }

  function updateChildView(childKey) {
    var data = DEMO_CHILDREN[childKey];
    if (!data) return;

    presensiStatus.textContent = data.attendanceStatus;
    presensiDetail.textContent = data.attendanceDetail;
    presensiSub.textContent = data.attendanceSub;
    if (cardPresensi) {
      cardPresensi.className = childKey === "raka"
        ? "preview-pastel-card card-mint"
        : "preview-pastel-card card-butter";
    }

    tugasStatus.textContent = data.taskStatus;
    tugasDetail.textContent = data.taskDetail;
    tugasSub.textContent = data.taskSub;

    sppStatus.textContent = data.sppStatus;
    sppDetail.textContent = data.sppDetail;
    sppSub.textContent = data.sppSub;
    if (cardSpp) {
      cardSpp.className = childKey === "raka"
        ? "preview-pastel-card card-mint"
        : "preview-pastel-card card-butter";
    }

    if (trendVal) trendVal.textContent = data.trendVal;
    if (trendSub) trendSub.textContent = data.trendSub;
    if (trendBarsWrap && data.trendBars) {
      var bars = trendBarsWrap.querySelectorAll(".trend-bar");
      for (var k = 0; k < bars.length; k++) {
        if (typeof data.trendBars[k] === "number") {
          bars[k].style.height = data.trendBars[k] + "%";
        }
      }
    }

    triggerSwitchMotion(cardPresensi);
    triggerSwitchMotion(cardTugas);
    triggerSwitchMotion(cardSpp);
    triggerSwitchMotion(trendCard);

    announceToScreenReader("Menampilkan data " + data.name + ", " + data.classGrade);
  }

  for (var i = 0; i < tabs.length; i++) {
    tabs[i].addEventListener("click", function () {
      for (var j = 0; j < tabs.length; j++) {
        tabs[j].classList.remove("is-active");
        tabs[j].setAttribute("aria-pressed", "false");
      }
      this.classList.add("is-active");
      this.setAttribute("aria-pressed", "true");
      var childKey = this.getAttribute("data-child");
      updateChildView(childKey);
    });
  }
}

function initRoleTabs() {
  var tablist = document.querySelector('[role="tablist"].role-tabs');
  if (!tablist) return;

  var tabs = tablist.querySelectorAll('[role="tab"]');
  var panels = document.querySelectorAll('[role="tabpanel"].role-panel');

  function switchTab(targetTab) {
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].classList.remove("is-active");
      tabs[i].setAttribute("aria-selected", "false");
      tabs[i].setAttribute("tabindex", "-1");
    }
    for (var j = 0; j < panels.length; j++) {
      panels[j].classList.remove("is-active");
      panels[j].hidden = true;
    }

    targetTab.classList.add("is-active");
    targetTab.setAttribute("aria-selected", "true");
    targetTab.removeAttribute("tabindex");
    targetTab.focus();

    var panelId = targetTab.getAttribute("aria-controls");
    var activePanel = document.getElementById(panelId);
    if (activePanel) {
      activePanel.classList.add("is-active");
      activePanel.hidden = false;
    }
  }

  for (var i = 0; i < tabs.length; i++) {
    tabs[i].addEventListener("click", function () {
      switchTab(this);
    });

    tabs[i].addEventListener("keydown", function (e) {
      var tabListArray = Array.prototype.slice.call(tabs);
      var index = tabListArray.indexOf(this);

      if (e.key === "ArrowRight") {
        e.preventDefault();
        var nextTab = tabListArray[(index + 1) % tabListArray.length];
        switchTab(nextTab);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        var prevTab = tabListArray[(index - 1 + tabListArray.length) % tabListArray.length];
        switchTab(prevTab);
      } else if (e.key === "Home") {
        e.preventDefault();
        switchTab(tabListArray[0]);
      } else if (e.key === "End") {
        e.preventDefault();
        switchTab(tabListArray[tabListArray.length - 1]);
      }
    });
  }
}

// Fallback for non-HTTPS origins or environments where navigator.clipboard is rejected
function copyTextFallback(text) {
  var textArea = document.createElement("textarea");
  textArea.value = text;
  textArea.style.position = "fixed";
  textArea.style.top = "0";
  textArea.style.left = "0";
  textArea.style.width = "2em";
  textArea.style.height = "2em";
  textArea.style.padding = "0";
  textArea.style.border = "none";
  textArea.style.outline = "none";
  textArea.style.boxShadow = "none";
  textArea.style.background = "transparent";
  document.body.appendChild(textArea);
  textArea.focus();
  textArea.select();
  var successful = false;
  try {
    successful = document.execCommand("copy");
  } catch (err) {
    successful = false;
  }
  document.body.removeChild(textArea);
  return successful;
}

function copyToClipboard(text, onSuccess, onError) {
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(onSuccess).catch(function () {
      var ok = copyTextFallback(text);
      if (ok && onSuccess) onSuccess();
      else if (!ok && onError) onError();
    });
  } else {
    var ok = copyTextFallback(text);
    if (ok && onSuccess) onSuccess();
    else if (!ok && onError) onError();
  }
}

function initCopyButtons() {
  var buttons = document.querySelectorAll(".btn-copy");
  for (var i = 0; i < buttons.length; i++) {
    buttons[i].addEventListener("click", function () {
      var btn = this;
      var textToCopy = btn.getAttribute("data-copy-text") || "";
      var defaultLabel = btn.getAttribute("data-default-label") || btn.textContent;
      if (!textToCopy) return;

      copyToClipboard(textToCopy, function () {
        btn.textContent = "Tersalin!";
        btn.classList.add("is-copied");
        announceToScreenReader(textToCopy + " berhasil disalin ke papan klip");
        setTimeout(function () {
          btn.textContent = defaultLabel;
          btn.classList.remove("is-copied");
        }, 2200);
      }, function () {
        btn.textContent = "Gagal Salin";
        setTimeout(function () {
          btn.textContent = defaultLabel;
        }, 2200);
      });
    });
  }
}

function initDemoLinks() {
  var cfg = window.NEOSCHOLA_CONFIG || {};
  var demoBtns = document.querySelectorAll(".btn-open-demo");
  var demoUrl = cfg.demoUrl || "https://app.neoschola.floc.site";
  for (var i = 0; i < demoBtns.length; i++) {
    demoBtns[i].setAttribute("href", demoUrl);
    demoBtns[i].setAttribute("target", "_blank");
    demoBtns[i].setAttribute("rel", "noopener noreferrer");
  }

  var btnWaConsult = document.getElementById("btn-wa-consult");
  if (btnWaConsult) {
    var waNumber = cfg.whatsappNumber || "6285791702218";
    var consultText = encodeURIComponent(
      "Halo Tim NeoSchola, saya ingin berkonsultasi mengenai portal sekolah."
    );
    btnWaConsult.setAttribute("href", "https://wa.me/" + waNumber + "?text=" + consultText);
  }

  var btnWaDirect = document.getElementById("btn-wa-direct");
  if (btnWaDirect) {
    var defaultWaNumber = cfg.whatsappNumber || "6285791702218";
    var defaultDirectText = encodeURIComponent(
      "Halo Tim NeoSchola, saya ingin menjadwalkan demo portal sekolah."
    );
    btnWaDirect.setAttribute("href", "https://wa.me/" + defaultWaNumber + "?text=" + defaultDirectText);
  }

  var linkContactEmail = document.getElementById("link-contact-email");
  if (linkContactEmail) {
    var contactEmail = cfg.contactEmail || "floccreativeid@gmail.com";
    linkContactEmail.setAttribute("href", "mailto:" + contactEmail);
    linkContactEmail.textContent = contactEmail;
  }
}

function initLeadForm() {
  var form = document.getElementById("lead-form");
  if (!form) return;

  var schoolNameInput = document.getElementById("lead-school-name");
  var schoolLevelSelect = document.getElementById("lead-school-level");
  var studentCountInput = document.getElementById("lead-student-count");
  var contactNameInput = document.getElementById("lead-contact-name");
  var notesInput = document.getElementById("lead-notes");

  var errorSchool = document.getElementById("error-school-name");
  var errorContact = document.getElementById("error-contact-name");

  var confirmationBox = document.getElementById("lead-confirmation");
  var btnWaDirect = document.getElementById("btn-wa-direct");
  var btnCopyMsg = document.getElementById("btn-copy-wa-message");

  function setFieldError(input, errorEl, hasError) {
    if (!input) return;
    if (hasError) {
      input.classList.add("has-error");
      input.setAttribute("aria-invalid", "true");
      if (errorEl) {
        input.setAttribute("aria-describedby", errorEl.id);
        errorEl.classList.add("is-visible");
      }
    } else {
      input.classList.remove("has-error");
      input.setAttribute("aria-invalid", "false");
      if (errorEl) {
        input.removeAttribute("aria-describedby");
        errorEl.classList.remove("is-visible");
      }
    }
  }

  function validate() {
    var isSchoolValid = Boolean(schoolNameInput.value.trim());
    setFieldError(schoolNameInput, errorSchool, !isSchoolValid);

    var isContactValid = Boolean(contactNameInput.value.trim());
    setFieldError(contactNameInput, errorContact, !isContactValid);

    return isSchoolValid && isContactValid;
  }

  schoolNameInput.addEventListener("input", function () {
    var hasError = !this.value.trim();
    setFieldError(this, errorSchool, hasError);
  });

  contactNameInput.addEventListener("input", function () {
    var hasError = !this.value.trim();
    setFieldError(this, errorContact, hasError);
  });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (!validate()) {
      var firstError = form.querySelector(".has-error");
      if (firstError) firstError.focus();
      return;
    }

    var schoolName = schoolNameInput.value.trim();
    var level = schoolLevelSelect.value || "Belum dipilih";
    var studentCount = studentCountInput.value.trim() || "-";
    var contactName = contactNameInput.value.trim();
    var notes = notesInput.value.trim() || "Tidak ada catatan tambahan";

    var waLines = [
      "Halo Tim NeoSchola, saya ingin menjadwalkan demo dan konsultasi implementasi portal sekolah:",
      "",
      "* Nama Sekolah: " + schoolName,
      "* Jenjang: " + level,
      "* Perkiraan Siswa: " + studentCount,
      "* Nama & Jabatan: " + contactName,
      "* Catatan Kebutuhan: " + notes,
      "",
      "Mohon informasi ketersediaan jadwal demo daring atau paparan di sekolah kami. Terima kasih."
    ];

    var waMessage = waLines.join("\n");
    var waNumber = (window.NEOSCHOLA_CONFIG && window.NEOSCHOLA_CONFIG.whatsappNumber) || "6285791702218";
    var waUrl = "https://wa.me/" + waNumber + "?text=" + encodeURIComponent(waMessage);

    window.open(waUrl, "_blank", "noopener,noreferrer");

    if (confirmationBox) {
      confirmationBox.hidden = false;
      confirmationBox.classList.add("is-visible");
      if (btnWaDirect) {
        btnWaDirect.setAttribute("href", waUrl);
      }
      if (btnCopyMsg) {
        btnCopyMsg.setAttribute("data-copy-text", waMessage);
      }
      confirmationBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
      announceToScreenReader("Jadwal demo berhasil disusun. Silakan lanjutkan ke WhatsApp.");
    }
  });
}

function initScrollReveal() {
  var targets = document.querySelectorAll("[data-reveal]");
  if (!targets.length) return;

  var reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reducedMotion || !("IntersectionObserver" in window)) {
    for (var i = 0; i < targets.length; i++) {
      targets[i].classList.add("is-revealed");
    }
    return;
  }

  function revealVisible() {
    var viewH = window.innerHeight || document.documentElement.clientHeight;
    for (var i = 0; i < targets.length; i++) {
      var el = targets[i];
      if (el.classList.contains("is-revealed")) continue;
      var rect = el.getBoundingClientRect();
      if (rect.top <= viewH + 80) {
        el.classList.add("is-revealed");
      }
    }
  }

  revealVisible();
  document.documentElement.classList.add("has-reveal");

  var observer = new IntersectionObserver(function (entries) {
    for (var i = 0; i < entries.length; i++) {
      if (entries[i].isIntersecting) {
        entries[i].target.classList.add("is-revealed");
        observer.unobserve(entries[i].target);
      }
    }
  }, {
    threshold: 0.01,
    rootMargin: "0px 0px 80px 0px"
  });

  for (var j = 0; j < targets.length; j++) {
    if (!targets[j].classList.contains("is-revealed")) {
      observer.observe(targets[j]);
    }
  }

  window.addEventListener("hashchange", revealVisible);
}

function formatRupiah(amount) {
  var rounded = Math.round(amount);
  return "Rp " + String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

function formatVideoTime(seconds) {
  var safeSec = Math.max(0, Math.floor(seconds || 0));
  var mins = Math.floor(safeSec / 60);
  var secs = safeSec % 60;
  return mins + ":" + (secs < 10 ? "0" + secs : String(secs));
}

function initMotionVideo() {
  var video = document.getElementById("motion-video");
  var btnPlay = document.getElementById("btn-video-play");
  var btnMute = document.getElementById("btn-video-mute");
  var timeStatus = document.getElementById("video-time-status");
  var chapterBtns = document.querySelectorAll("[data-video-chapter]");

  if (!video) return;

  var fallbackDuration = 35;
  var explicitlyPaused = false;
  var pendingSeekTime = null;

  function updateTimeStatus(currentSec, durationSec) {
    if (!timeStatus) return;
    var total = durationSec && isFinite(durationSec) ? durationSec : fallbackDuration;
    timeStatus.textContent = formatVideoTime(currentSec) + " / " + formatVideoTime(total);
  }

  function syncActiveChapter(currentSec) {
    if (!chapterBtns.length) return;
    var activeIndex = 0;
    for (var i = 0; i < chapterBtns.length; i++) {
      var ts = parseFloat(chapterBtns[i].getAttribute("data-video-chapter")) || 0;
      if (currentSec + 0.15 >= ts) {
        activeIndex = i;
      }
    }
    for (var j = 0; j < chapterBtns.length; j++) {
      var isCurrent = j === activeIndex;
      chapterBtns[j].classList.toggle("is-active", isCurrent);
      chapterBtns[j].setAttribute("aria-pressed", isCurrent ? "true" : "false");
    }
  }

  function syncControls() {
    if (btnPlay) {
      var isPlaying = !video.paused && !video.ended;
      btnPlay.textContent = isPlaying ? "Jeda Video" : "Putar Video";
      btnPlay.setAttribute("aria-pressed", isPlaying ? "true" : "false");
      btnPlay.classList.toggle("is-active", isPlaying);
    }
    if (btnMute) {
      var isMuted = Boolean(video.muted);
      btnMute.textContent = isMuted ? "Aktifkan Suara" : "Bisukan Suara";
      btnMute.setAttribute("aria-pressed", isMuted ? "true" : "false");
      btnMute.classList.toggle("is-active", isMuted);
    }
  }

  if (btnPlay) {
    btnPlay.addEventListener("click", function () {
      if (video.paused || video.ended) {
        explicitlyPaused = false;
        var playPromise = video.play();
        if (playPromise && typeof playPromise.catch === "function") {
          playPromise.catch(function () {});
        }
      } else {
        explicitlyPaused = true;
        video.pause();
      }
    });
  }

  if (btnMute) {
    btnMute.addEventListener("click", function () {
      video.muted = !video.muted;
      syncControls();
    });
  }

  for (var i = 0; i < chapterBtns.length; i++) {
    chapterBtns[i].addEventListener("click", function () {
      var targetTime = parseFloat(this.getAttribute("data-video-chapter")) || 0;
      syncActiveChapter(targetTime);
      updateTimeStatus(targetTime, video.duration || fallbackDuration);

      if (video.readyState >= 1) {
        video.currentTime = targetTime;
        pendingSeekTime = null;
      } else {
        pendingSeekTime = targetTime;
        video.load();
      }

      if (!explicitlyPaused) {
        var playPromise = video.play();
        if (playPromise && typeof playPromise.catch === "function") {
          playPromise.catch(function () {});
        }
      }
    });
  }

  video.addEventListener("loadedmetadata", function () {
    if (pendingSeekTime !== null) {
      video.currentTime = pendingSeekTime;
      pendingSeekTime = null;
    }
    updateTimeStatus(video.currentTime, video.duration || fallbackDuration);
  });

  video.addEventListener("play", function () {
    explicitlyPaused = false;
    syncControls();
  });

  video.addEventListener("pause", function () {
    if (!video.ended) {
      explicitlyPaused = true;
    }
    syncControls();
  });

  video.addEventListener("ended", function () {
    explicitlyPaused = false;
    syncControls();
  });

  video.addEventListener("volumechange", syncControls);

  video.addEventListener("timeupdate", function () {
    updateTimeStatus(video.currentTime, video.duration || fallbackDuration);
    syncActiveChapter(video.currentTime);
  });

  syncControls();
  updateTimeStatus(0, fallbackDuration);
}

function initPricingBilling() {
  var billingButtons = document.querySelectorAll("[data-billing-period]");
  var tierCards = document.querySelectorAll("[data-tier-card]");
  var subcaption = document.getElementById("billing-subcaption");

  if (!billingButtons.length || !tierCards.length) return;

  var TIER_DATA = {
    starter: {
      monthlyBase: 500000,
      minStudents: 100,
      maxStudents: 100,
      singlePoint: true,
      monthlyRateText: "Mulai Rp 5.000/anak/bln (di 100 siswa)"
    },
    reguler: {
      monthlyBase: 1000000,
      minStudents: 101,
      maxStudents: 250,
      singlePoint: false,
      monthlyRateText: "Rp 4.000 - Rp 9.900/anak/bln (Rp 4.000 di 250 siswa)"
    },
    growth: {
      monthlyBase: 1500000,
      minStudents: 251,
      maxStudents: 500,
      singlePoint: false,
      monthlyRateText: "Rp 3.000 - Rp 6.000/anak/bln (Rp 3.000 di 500 siswa)"
    },
    scale: {
      monthlyBase: 2500000,
      minStudents: 501,
      maxStudents: 1000,
      singlePoint: false,
      monthlyRateText: "Rp 2.500 - Rp 5.000/anak/bln (Rp 2.500 di 1.000 siswa)"
    }
  };

  var SUBCAPTIONS = {
    monthly: "Tarif bulanan reguler pasca-pilot. Pembayaran tahunan (bayar 10 bulan untuk 12 bulan) menurunkan tarif efektif mulai Rp 2.083/anak/bln.",
    semester: "Pembayaran per 6 bulan dengan diskon 10%. Anggaran semester pasti tanpa biaya tambahan saat jumlah siswa bertambah dalam batas paket.",
    annual: "Pembayaran tahunan: bayar 10 bulan untuk 12 bulan layanan (Gratis 2 Bulan). Tarif efektif turun mulai Rp 2.083/anak/bln."
  };

  window.NEOSCHOLA_ACTIVE_BILLING = "monthly";

  function renderPeriod(period) {
    window.NEOSCHOLA_ACTIVE_BILLING = period;

    for (var i = 0; i < billingButtons.length; i++) {
      var btnPeriod = billingButtons[i].getAttribute("data-billing-period");
      var isActive = btnPeriod === period;
      billingButtons[i].classList.toggle("is-active", isActive);
      billingButtons[i].setAttribute("aria-pressed", isActive ? "true" : "false");
    }

    if (subcaption && SUBCAPTIONS[period]) {
      subcaption.textContent = SUBCAPTIONS[period];
    }

    for (var j = 0; j < tierCards.length; j++) {
      var card = tierCards[j];
      var key = card.getAttribute("data-tier-card");
      var tier = TIER_DATA[key];
      if (!tier) continue;

      var priceEl = card.querySelector("[data-tier-price]");
      var noteEl = card.querySelector("[data-tier-billing-note]");
      var perStudentEl = card.querySelector("[data-tier-per-student]");

      var monthlyEquiv = tier.monthlyBase;
      var billingNote = "Ditagih bulanan";
      var perStudentText = tier.monthlyRateText;

      if (period === "semester") {
        monthlyEquiv = Math.round((tier.monthlyBase * 9) / 10);
        var semesterTotal = Math.round((tier.monthlyBase * 6 * 9) / 10);
        billingNote = "Total " + formatRupiah(semesterTotal) + " / 6 bln (hemat 10%)";
        var semMinRate = Math.round(monthlyEquiv / tier.maxStudents);
        if (tier.singlePoint) {
          perStudentText = "Mulai " + formatRupiah(semMinRate) + "/anak/bln (di " + tier.maxStudents + " siswa)";
        } else {
          var semMaxRate = Math.round(monthlyEquiv / tier.minStudents);
          var maxCapStr = tier.maxStudents === 1000 ? "1.000" : String(tier.maxStudents);
          perStudentText = formatRupiah(semMinRate) + " - " + formatRupiah(semMaxRate) + "/anak/bln (" + formatRupiah(semMinRate) + " di " + maxCapStr + " siswa)";
        }
      } else if (period === "annual") {
        monthlyEquiv = Math.round((tier.monthlyBase * 10) / 12);
        var annualTotal = tier.monthlyBase * 10;
        billingNote = "Total " + formatRupiah(annualTotal) + " / thn (gratis 2 bln)";
        var annMinRate = Math.round((tier.monthlyBase * 10) / (12 * tier.maxStudents));
        if (tier.singlePoint) {
          perStudentText = "Mulai " + formatRupiah(annMinRate) + "/anak/bln (di " + tier.maxStudents + " siswa)";
        } else {
          var annMaxRate = Math.round((tier.monthlyBase * 10) / (12 * tier.minStudents));
          var maxCapFormatted = tier.maxStudents === 1000 ? "1.000" : String(tier.maxStudents);
          perStudentText = formatRupiah(annMinRate) + " - " + formatRupiah(annMaxRate) + "/anak/bln (" + formatRupiah(annMinRate) + " di " + maxCapFormatted + " siswa)";
        }
      }

      if (priceEl) priceEl.textContent = formatRupiah(monthlyEquiv);
      if (noteEl) noteEl.textContent = billingNote;
      if (perStudentEl) perStudentEl.textContent = perStudentText;
    }
  }

  for (var k = 0; k < billingButtons.length; k++) {
    billingButtons[k].addEventListener("click", function () {
      var nextPeriod = this.getAttribute("data-billing-period") || "monthly";
      renderPeriod(nextPeriod);
    });
  }

  renderPeriod("monthly");
}

function initCostComparison() {
  var scaleBtns = document.querySelectorAll("[data-compare-scale]");
  var chartGroups = document.querySelectorAll("[data-chart-scale]");
  var tableRows = document.querySelectorAll("[data-compare-row]");
  var scaleLabel = document.getElementById("savings-scale-label");
  var headlineEl = document.getElementById("savings-headline");
  var detailEl = document.getElementById("savings-detail");
  var ctaEl = document.getElementById("savings-cta");

  if (!scaleBtns.length) return;

  var SCALE_MAP = {
    "100": {
      scaleText: "100 Siswa",
      studentsInput: "100 siswa",
      tierName: "Starter",
      planName: "Starter (≤ 100 siswa)",
      flatPrice: 500000,
      perChild: 5000,
      marketPrice: 1000000,
      savingsMonthly: 500000,
      savingsPct: "50%"
    },
    "250": {
      scaleText: "250 Siswa",
      studentsInput: "250 siswa",
      tierName: "Reguler",
      planName: "Reguler (101 - 250 siswa)",
      flatPrice: 1000000,
      perChild: 4000,
      marketPrice: 2500000,
      savingsMonthly: 1500000,
      savingsPct: "60%"
    },
    "500": {
      scaleText: "500 Siswa",
      studentsInput: "500 siswa",
      tierName: "Growth",
      planName: "Growth (251 - 500 siswa)",
      flatPrice: 1500000,
      perChild: 3000,
      marketPrice: 5000000,
      savingsMonthly: 3500000,
      savingsPct: "70%"
    },
    "1000": {
      scaleText: "1.000 Siswa",
      studentsInput: "1.000 siswa",
      tierName: "Scale",
      planName: "Scale (501 - 1.000 siswa)",
      flatPrice: 2500000,
      perChild: 2500,
      marketPrice: 10000000,
      savingsMonthly: 7500000,
      savingsPct: "75%"
    }
  };

  function selectScale(scaleKey) {
    var info = SCALE_MAP[scaleKey];
    if (!info) return;

    for (var i = 0; i < scaleBtns.length; i++) {
      var isMatch = scaleBtns[i].getAttribute("data-compare-scale") === scaleKey;
      scaleBtns[i].classList.toggle("is-active", isMatch);
      scaleBtns[i].setAttribute("aria-pressed", isMatch ? "true" : "false");
    }

    for (var j = 0; j < chartGroups.length; j++) {
      var isChartMatch = chartGroups[j].getAttribute("data-chart-scale") === scaleKey;
      chartGroups[j].classList.toggle("is-selected", isChartMatch);
      if (isChartMatch) {
        chartGroups[j].setAttribute("aria-current", "true");
      } else {
        chartGroups[j].removeAttribute("aria-current");
      }
    }

    for (var k = 0; k < tableRows.length; k++) {
      var isRowMatch = tableRows[k].getAttribute("data-compare-row") === scaleKey;
      tableRows[k].classList.toggle("is-selected", isRowMatch);
    }

    if (scaleLabel) {
      scaleLabel.textContent = "Simulasi Skala " + info.scaleText + " (Paket " + info.tierName + ")";
    }
    if (headlineEl) {
      headlineEl.textContent = "Hemat " + formatRupiah(info.savingsMonthly) + "/bln (" + info.savingsPct + ") dibanding rata-rata tarif per anak";
    }
    if (detailEl) {
      var annualSavings = info.savingsMonthly * 12;
      detailEl.textContent =
        "NeoSchola " + info.tierName + " " + formatRupiah(info.flatPrice) + "/bln (" + formatRupiah(info.perChild) + "/anak) vs rata-rata tarif pasaran Rp 10.000/siswa/bln (" + formatRupiah(info.marketPrice) + "/bln). Efisiensi anggaran tahunan " + formatRupiah(annualSavings) + "/tahun.";
    }
    if (ctaEl) {
      ctaEl.setAttribute("data-select-plan", info.planName);
      ctaEl.setAttribute("data-select-students", info.studentsInput);
    }
  }

  for (var m = 0; m < scaleBtns.length; m++) {
    scaleBtns[m].addEventListener("click", function () {
      var nextScale = this.getAttribute("data-compare-scale");
      if (nextScale) selectScale(nextScale);
    });
  }

  selectScale("100");
}

function initPlanPrefill() {
  var planButtons = document.querySelectorAll("[data-select-plan]");
  var kontakSection = document.getElementById("kontak");
  var schoolNameInput = document.getElementById("lead-school-name");
  var studentCountInput = document.getElementById("lead-student-count");
  var notesInput = document.getElementById("lead-notes");

  if (!planButtons.length || !kontakSection) return;

  var BILLING_LABELS = {
    monthly: "Bulanan",
    semester: "Semester (6 bln, Hemat 10%)",
    annual: "Tahunan (12 bln, Gratis 2 Bulan)"
  };

  for (var i = 0; i < planButtons.length; i++) {
    planButtons[i].addEventListener("click", function (e) {
      e.preventDefault();

      var planName = this.getAttribute("data-select-plan") || "";
      var students = this.getAttribute("data-select-students") || "";
      var activePeriod = window.NEOSCHOLA_ACTIVE_BILLING || "monthly";
      var billingLabel = BILLING_LABELS[activePeriod] || "Bulanan";

      if (studentCountInput && students) {
        studentCountInput.value = students;
      }

      if (notesInput && planName) {
        var isSpecialPlan = planName.indexOf("Pilot") === 0 || planName.indexOf("Custom") === 0;
        var planLine = isSpecialPlan
          ? "Pilihan paket: " + planName + "."
          : "Pilihan paket: " + planName + ", periode bayar: " + billingLabel + ".";

        var currentNotes = notesInput.value.trim();
        if (!currentNotes || currentNotes.indexOf("Pilihan paket:") === 0) {
          notesInput.value = planLine;
        } else {
          notesInput.value = planLine + "\n" + currentNotes;
        }
      }

      var reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      kontakSection.scrollIntoView({
        behavior: reducedMotion ? "auto" : "smooth",
        block: "start"
      });

      if (schoolNameInput) {
        try {
          schoolNameInput.focus({ preventScroll: true });
        } catch (err) {
          schoolNameInput.focus();
        }
      }

      announceToScreenReader("Formulir konsultasi diisi untuk paket " + planName);
    });
  }
}

