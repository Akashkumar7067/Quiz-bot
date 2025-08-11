


var PRELOAD_BATCH = 12;  
var SECONDS_PER_Q = 60;   

var buffer = [];       
var current = null;     
var qIndex = 0;       
var timerInterval = null;
var timeLeft = SECONDS_PER_Q;
var score = 0;

var localMathQuestions = [
  { question: "What is 12 × 8 ?", correct_answer: "96", incorrect_answers: ["88","86","102"], category: "Math" },
  { question: "What is the square root of 144?", correct_answer: "12", incorrect_answers: ["14","10","16"], category: "Math" },
  { question: "What is 7 + 6 × 5 ?", correct_answer: "37", incorrect_answers: ["65","60","57"], category: "Math" },
  { question: "What is 2 to the power 6?", correct_answer: "64", incorrect_answers: ["32","128","16"], category: "Math" },
  { question: "If x + 3 = 10, x = ?", correct_answer: "7", incorrect_answers: ["6","8","5"], category: "Math" }
];

/* HELPERS */
function el(id) { return document.getElementById(id); }
function setStatus(txt) { el("status").textContent = txt || ""; }
function decodeHTML(html) { var t = document.createElement("textarea"); t.innerHTML = html; return t.value; }

/* Map category name to OpenTDB category or local */
function apiUrlFor(category, difficulty) {
  var diffPart = (difficulty && difficulty !== "any") ? ("&difficulty=" + difficulty) : "";
  if (category === "coding") {
    return "https://opentdb.com/api.php?amount=" + PRELOAD_BATCH + "&type=multiple&category=18" + diffPart;
  } else if (category === "science") {
    // 17 = Science & Nature
    return "https://opentdb.com/api.php?amount=" + PRELOAD_BATCH + "&type=multiple&category=17" + diffPart;
  } else if (category === "general") {
    return "https://opentdb.com/api.php?amount=" + PRELOAD_BATCH + "&type=multiple" + diffPart;
  } else if (category === "math") {
    // math handled locally — return null
    return null;
  }
  return "https://opentdb.com/api.php?amount=" + PRELOAD_BATCH + "&type=multiple" + diffPart;
}
 window.onload = function() {
      const savedName = localStorage.getItem('playerName');
      if (savedName) {
        document.getElementById('nameInput').value = savedName;
        document.getElementById('playerName').textContent = savedName;
      }

      document.getElementById('startBtn').addEventListener('click', () => {
        const name = document.getElementById('nameInput').value.trim();
        if (name) {
          localStorage.setItem('playerName', name);
          document.getElementById('playerName').textContent = name;
          document.getElementById('startPopup').style.display = 'none';
          document.getElementById('app').style.display = 'block';
        } else {
          alert('Please enter your name');
        }
      });
    }
/* PRELOAD: fetch a batch (or fill from local) */
function preload(category, difficulty) {
  if (!navigator.onLine && category !== "math") {
    setStatus("⚠ Offline. Using preloaded/local questions.");
    return;
  }

  var url = apiUrlFor(category, difficulty);
  if (!url) {
    // use local math questions — clone array into buffer (shuffle)
    var copy = localMathQuestions.slice(0);
    shuffleArray(copy);
    buffer = buffer.concat(copy);
    setStatus("");
    return;
  }

  setStatus("⏳ Preloading questions...");
  var controller = null;
  try { controller = new AbortController(); } catch (e) { controller = null; }
  var signal = controller ? controller.signal : null;
  var timeoutId = null;
  if (controller) timeoutId = setTimeout(function() { controller.abort(); }, 10000);

  fetch(url, { signal: signal }).then(function(res) {
    if (timeoutId) clearTimeout(timeoutId);
    return res.json();
  }).then(function(data) {
    if (data && data.results && data.results.length) {
      // push into buffer
      for (var i = 0; i < data.results.length; i++) buffer.push(data.results[i]);
      setStatus("");
    } else {
      setStatus("⚠ No questions returned.");
    }
  }).catch(function(err) {
    if (timeoutId) clearTimeout(timeoutId);
    console.error("Preload error:", err);
    if (!navigator.onLine) setStatus("⚠ Offline. Using local/preloaded questions.");
    else setStatus("⚠ Failed to preload. Retry soon.");
  });
}

/* Start quiz from popup */
document.addEventListener("DOMContentLoaded", function() {
  el("startBtn").addEventListener("click", function() {
    var name = el("nameInput").value.trim() || "Guest";
    var category = el("categorySelect").value || "general";
    var difficulty = el("difficultySelect").value || "any";
    localStorage.setItem("studentName", name);
    localStorage.setItem("quizCategory", category);
    localStorage.setItem("quizDifficulty", difficulty);
    el("playerName").textContent = name;
    el("startPopup").style.display = "none";
    el("app").style.display = "block";

    // preload initial batch then show first
    preload(category, difficulty);
    // If math, buffer filled instantly; for remote, wait a little then show
    // We'll try to show first as soon as buffer has at least 1, polling shortly
    waitForBufferAndStart();
    // attach controls
    el("skipBtn").addEventListener("click", function() { skipQuestion(); });
    el("endBtn").addEventListener("click", function() { endQuiz(); });
  });

  // network indicator
  function updateNetwork() {
    if (navigator.onLine) { el("netWarning").style.display = "none"; setStatus(""); }
    else { el("netWarning").style.display = "block"; setStatus("⚠ Offline — using preloaded/local questions."); }
  }
  updateNetwork();
  window.addEventListener("online", updateNetwork);
  window.addEventListener("offline", updateNetwork);
});

/* Wait until buffer has something then start */
function waitForBufferAndStart() {
  var tries = 0;
  var iv = setInterval(function() {
    tries++;
    if (buffer.length > 0) {
      clearInterval(iv);
      showNextFromBuffer();
      // ensure background preload keeps buffer topped up
      var cat = localStorage.getItem("quizCategory") || "general";
      var diff = localStorage.getItem("quizDifficulty") || "any";
      preloadIfNeeded(cat, diff);
    } else if (tries > 12) { // waited ~12*500ms = 6s
      clearInterval(iv);
      // no buffer yet — try fetch again and inform user
      var cat = localStorage.getItem("quizCategory") || "general";
      var diff = localStorage.getItem("quizDifficulty") || "any";
      preload(cat, diff);
      setStatus("Please wait, loading questions...");
      // continue waiting
      waitForBufferAndStart();
    }
  }, 500);
}

/* Show next question from buffer instantly */
function showNextFromBuffer() {
  if (buffer.length === 0) {
    setStatus("No questions available right now.");
    return;
  }
  current = buffer.shift();
  qIndex++;
  el("qNum").textContent = qIndex;
  el("categoryLabel").textContent = decodeHTML(current.category || localStorage.getItem("quizCategory") || "Category");
  el("questionBox").innerHTML = decodeHTML(current.question || current.question);
  renderOptions(current);
  resetTimer(SECONDS_PER_Q);

  // background refill if low
  var cat = localStorage.getItem("quizCategory") || "general";
  var diff = localStorage.getItem("quizDifficulty") || "any";
  preloadIfNeeded(cat, diff);
}

/* Render answer buttons */
function renderOptions(qObj) {
  var answersEl = el("answers");
  answersEl.innerHTML = "";
  var optionsArr = [];
  // OpenTDB format: incorrect_answers array + correct_answer
  if (qObj.incorrect_answers && qObj.correct_answer) {
    for (var i = 0; i < qObj.incorrect_answers.length; i++) optionsArr.push(qObj.incorrect_answers[i]);
    optionsArr.push(qObj.correct_answer);
  } else if (qObj.options) { // custom format
    for (var k = 0; k < qObj.options.length; k++) optionsArr.push(qObj.options[k]);
  } else {
    // fallback: treat the question text as single correct (shouldn't happen)
    optionsArr.push(qObj.correct_answer || "Yes");
  }
  // shuffle options
  shuffleArray(optionsArr);
  for (var j = 0; j < optionsArr.length; j++) {
    var b = document.createElement("button");
    b.textContent = decodeHTML(optionsArr[j]);
    b.className = "option-btn";
    (function(btnEl, selText) {
      btnEl.addEventListener("click", function() { checkAnswer(btnEl, selText, qObj.correct_answer); });
    })(b, optionsArr[j]);
    answersEl.appendChild(b);
  }
}

/* Check answer */
function checkAnswer(btnEl, selected, correct) {
  // disable all buttons
  var btns = document.querySelectorAll("#answers button");
  for (var i = 0; i < btns.length; i++) { btns[i].disabled = true; btns[i].classList.add("disabled"); }

  // mark
  if (selected === correct) {
    btnEl.classList.add("correct");
    score += 10;
    el("score").textContent = score;
  } else {
    btnEl.classList.add("wrong");
    // highlight correct
    for (var k = 0; k < btns.length; k++) {
      if (btns[k].textContent === correct) btns[k].classList.add("correct");
    }
  }

  stopTimer();
  // small pause then next
  setTimeout(function() { showNextFromBuffer(); }, 1000);
}

/* Skip */
function skipQuestion() {
  stopTimer();
  // show next instantly if buffer has
  if (buffer.length > 0) showNextFromBuffer();
  else {
    // attempt preload then inform user
    var cat = localStorage.getItem("quizCategory") || "general";
    var diff = localStorage.getItem("quizDifficulty") || "any";
    preload(cat, diff);
    setStatus("Loading next question...");
  }
}

/* End quiz */
function endQuiz() {
  stopTimer();
  setStatus("Quiz ended. Your score: " + score);
  setTimeout(function() { alert("Quiz finished! Score: " + score); window.location.reload(); }, 300);
}

/* Timer functions */
function resetTimer(seconds) {
  stopTimer();
  timeLeft = seconds;
  el("timeText").textContent = timeLeft;
  var fill = el("timerFill");
  fill.style.transition = "none";
  fill.style.width = "100%";
  // force reflow
  void fill.offsetWidth;
  fill.style.transition = "width " + seconds + "s linear";
  fill.style.width = "0%";

  timerInterval = setInterval(function() {
    timeLeft -= 1;
    if (timeLeft < 0) timeLeft = 0;
    el("timeText").textContent = timeLeft;
    if (timeLeft <= 0) {
      stopTimer();
      // mark correct
      var btns = document.querySelectorAll("#answers button");
      for (var i = 0; i < btns.length; i++) {
        btns[i].disabled = true;
        if (btns[i].textContent === current.correct_answer) btns[i].classList.add("correct");
      }
      setTimeout(function() { showNextFromBuffer(); }, 900);
    }
  }, 1000);
}
function stopTimer() { if (timerInterval) { clearInterval(timerInterval); timerInterval = null; } }

/* Preload-if-needed */
function preloadIfNeeded(cat, diff) {
  if (buffer.length <= 4) preload(cat, diff);
}

/* UTILS */
function shuffleArray(arr) {
  for (var i = arr.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
  }
}

/* helper to start show when buffer available */
function showNextFromBufferIfReady() {
  if (buffer.length > 0) showNextFromBuffer();
}

/* Expose for debugging (optional) */
window.__quiz_debug = {
  buffer: buffer,
  preload: preload,
  showNext: showNextFromBuffer,
  shuffle: shuffleArray
};

