/* ==========================================================================
   Gautham Krishna Personal Website - Interactive Logic (app.js)
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {

  /* ==========================================================================
     1. THEME ENGINE (Daylight vs Noir Toggling)
     ========================================================================== */
  const themeToggle = document.getElementById('theme-toggle');
  const toggleIcon = themeToggle.querySelector('.toggle-icon');
  const toggleLabel = themeToggle.querySelector('.toggle-label');
  
  // Set theme helper
  function setTheme(theme) {
    if (theme === 'noir') {
      document.documentElement.setAttribute('data-theme', 'noir');
      toggleIcon.textContent = '☀️';
      toggleLabel.textContent = 'LIGHT';
      localStorage.setItem('theme', 'noir');
    } else {
      document.documentElement.removeAttribute('data-theme');
      toggleIcon.textContent = '🌙';
      toggleLabel.textContent = 'NOIR';
      localStorage.setItem('theme', 'daylight');
    }
  }

  // Load theme preference
  const savedTheme = localStorage.getItem('theme');
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  
  if (savedTheme === 'noir' || (!savedTheme && prefersDark)) {
    setTheme('noir');
  } else {
    setTheme('daylight');
  }

  // Theme button click
  themeToggle.addEventListener('click', () => {
    const currentTheme = document.documentElement.getAttribute('data-theme');
    if (currentTheme === 'noir') {
      setTheme('daylight');
    } else {
      setTheme('noir');
    }
  });


  /* ==========================================================================
     2. WEB AUDIO API SYNTH ENGINE
     ========================================================================== */
  let audioCtx = null;
  const activeOscillators = {}; // Store running oscillators by pad ID
  
  // DOM Elements
  const dialVolume = document.getElementById('dial-volume');
  const valVolume = document.getElementById('val-volume');
  const dialOctave = document.getElementById('dial-octave');
  const valOctave = document.getElementById('val-octave');
  const synthWave = document.getElementById('synth-wave');
  const synthPads = document.querySelectorAll('.synth-pad');

  // Map semitones from C to high D# relative to C4 (MIDI 60)
  // Index: C=0, C#=1, D=2, D#=3, E=4, F=5, F#=6, G=7, G#=8, A=9, A#=10, B=11, C+1=12, C#+1=13, D+1=14, D#+1=15
  const noteOffsets = {
    'C': 0, 'C#': 1, 'D': 2, 'D#': 3,
    'E': 4, 'F': 5, 'F#': 6, 'G': 7,
    'G#': 8, 'A': 9, 'A#': 10, 'B': 11,
    'C+': 12, 'C#+': 13, 'D+': 14, 'D#+': 15
  };

  // Convert note and octave to frequency
  function getFrequency(note, octave) {
    const offset = noteOffsets[note];
    // A4 is MIDI note 69, which is 440Hz
    // MIDI note for C (octave) is: 12 * (octave + 1)
    // C4 is MIDI note 60.
    const baseMidi = 12 * (octave + 1); // C at selected octave
    const noteMidi = baseMidi + offset;
    // freq = 440 * 2^((midi - 69) / 12)
    return 440 * Math.pow(2, (noteMidi - 69) / 12);
  }

  // Audio Context initialization helper
  function initAudio() {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
  }

  // Update volume dial indicator
  dialVolume.addEventListener('input', (e) => {
    valVolume.textContent = Math.round(e.target.value * 100) + '%';
  });

  // Update octave dial indicator
  dialOctave.addEventListener('input', (e) => {
    valOctave.textContent = 'C' + e.target.value;
  });

  // Play Synth Tone
  function playTone(noteName, padId) {
    initAudio();
    if (!audioCtx) return;

    // Stop existing tone on this pad if any
    stopTone(padId);

    const octave = parseInt(dialOctave.value);
    const frequency = getFrequency(noteName, octave);
    const volume = parseFloat(dialVolume.value);
    const waveType = synthWave.value;

    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();

    osc.type = waveType;
    osc.frequency.setValueAtTime(frequency, audioCtx.currentTime);
    
    // Connect nodes
    osc.connect(gainNode);
    gainNode.connect(audioCtx.destination);

    // Fade in slightly to prevent pop clicks
    gainNode.gain.setValueAtTime(0, audioCtx.currentTime);
    gainNode.gain.linearRampToValueAtTime(volume * 0.4, audioCtx.currentTime + 0.01);

    osc.start();
    
    // Save reference
    activeOscillators[padId] = { osc, gainNode };
  }

  // Stop Synth Tone
  function stopTone(padId) {
    const active = activeOscillators[padId];
    if (active) {
      const { osc, gainNode } = active;
      // Fade out to prevent click pop
      try {
        gainNode.gain.setValueAtTime(gainNode.gain.value, audioCtx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.15);
        osc.stop(audioCtx.currentTime + 0.16);
      } catch (e) {
        // Handle instances where audio context is suspended or stopped
        try { osc.stop(); } catch (err) {}
      }
      delete activeOscillators[padId];
    }
  }

  // Bind mouse/touch actions to synth pads
  synthPads.forEach(pad => {
    const note = pad.getAttribute('data-note');
    const id = pad.id;

    // Event handles
    const handleStart = (e) => {
      e.preventDefault();
      pad.classList.add('playing');
      playTone(note, id);
    };

    const handleEnd = (e) => {
      e.preventDefault();
      pad.classList.remove('playing');
      stopTone(id);
    };

    // Mouse Listeners
    pad.addEventListener('mousedown', handleStart);
    pad.addEventListener('mouseup', handleEnd);
    pad.addEventListener('mouseleave', handleEnd);

    // Touch Listeners (Prevent scroll disruption during key play)
    pad.addEventListener('touchstart', handleStart, { passive: false });
    pad.addEventListener('touchend', handleEnd, { passive: false });
    pad.addEventListener('touchcancel', handleEnd, { passive: false });
  });


  /* ==========================================================================
     3. VIBE TERMINAL CONSOLE EMULATOR
     ========================================================================== */
  const terminalForm = document.getElementById('terminal-form');
  const terminalInput = document.getElementById('terminal-input');
  const terminalOutput = document.getElementById('terminal-output');

  function appendTerminalLine(text, className = '') {
    const line = document.createElement('div');
    line.className = 'line' + (className ? ' ' + className : '');
    line.innerHTML = text;
    terminalOutput.appendChild(line);
    
    // Keep scrolled down
    terminalOutput.scrollTop = terminalOutput.scrollHeight;
  }

  // Command Parser
  function executeCommand(rawCommand) {
    const command = rawCommand.trim().toLowerCase();
    
    // Output prompt
    appendTerminalLine(`<span class="prompt">gautham@workspace:~$</span> ${rawCommand}`, 'line-input-echo');

    if (!command) return;

    switch (command) {
      case 'help':
        appendTerminalLine('Available commands:');
        appendTerminalLine('  <span class="highlight-yellow">about</span>     - display bio summary');
        appendTerminalLine('  <span class="highlight-yellow">skills</span>    - check technical stack ratings');
        appendTerminalLine('  <span class="highlight-yellow">projects</span>  - list selected engineering projects');
        appendTerminalLine('  <span class="highlight-yellow">contact</span>   - output email and locations');
        appendTerminalLine('  <span class="highlight-yellow">theme</span>     - toggle Daylight/Noir display theme');
        appendTerminalLine('  <span class="highlight-yellow">clear</span>     - clear output logs');
        break;

      case 'about':
        appendTerminalLine('Gautham Krishna -- Creative Technologist & Startup Founder.');
        appendTerminalLine('Based in Caliut, India. Specialize in AI animations, backend APIs, and Web Audio synthesizers.Founder and CEO of DiSEC solutions An AI First Semicundoctor firm.');
        break;

      case 'skills':
        appendTerminalLine('Technical Stack Initialization Feed:');
        appendTerminalLine
        appendTerminalLine('  React/Next: [████████████████░░░] 90%');
        appendTerminalLine('  Python:     [██████████████░░░░░] 85%');
        appendTerminalLine('  CSS Layout: [████████████████░░░] 92%');
        appendTerminalLine('  AI:         [████████████████░░░] 95%');
        appendTerminalLine('  TypeScript: [██████░░░░░░░░░░░░░] 25%');
        break;

      case 'projects':
        appendTerminalLine('Selected Log Archive:');
        appendTerminalLine('  1. <span class="highlight-cyan">NEO-DASHBOARD</span>: Real-time visualization charting engine.');
        appendTerminalLine('  2. <span class="highlight-cyan">PIXEL-SYNTH ENGINE</span>: Canvas synthesizer modules.');
        break;

      case 'contact':
        appendTerminalLine('Contact channels:');
        appendTerminalLine('  Email:    <a href="mailto:gautham@workspace.sh" class="email-link">gautham@workspace.sh</a>');
        appendTerminalLine('  Location: Calicut, India');
        break;

      case 'theme':
        const currentTheme = document.documentElement.getAttribute('data-theme');
        if (currentTheme === 'noir') {
          setTheme('daylight');
          appendTerminalLine('Theme updated to daylight. Light mode active.');
        } else {
          setTheme('noir');
          appendTerminalLine('Theme updated to noir. Dark mode active.');
        }
        break;

      case 'clear':
        terminalOutput.innerHTML = '';
        break;

      default:
        appendTerminalLine(`terminal: command not found: <span class="highlight-coral">${command}</span>. Type <span class="highlight-yellow">help</span> for commands.`, 'line-error');
        break;
    }
  }

  terminalForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const cmd = terminalInput.value;
    terminalInput.value = '';
    executeCommand(cmd);
  });


  /* ==========================================================================
     4. BUG SQUASHER CLICKER GAME
     ========================================================================== */
  const btnStartGame = document.getElementById('btn-start-game');
  const gamePlayArea = document.getElementById('game-play-area');
  const gameStartOverlay = document.getElementById('game-start-overlay');
  const gameScore = document.getElementById('game-score');

  let score = 0;
  let gameRunning = false;
  let spawnInterval = null;

  // Sound effect helper using oscillator
  function playSquashSound() {
    if (!audioCtx) return;
    try {
      const osc = audioCtx.createOscillator();
      const gainNode = audioCtx.createGain();
      
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(600, audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(100, audioCtx.currentTime + 0.1);
      
      gainNode.gain.setValueAtTime(0.2, audioCtx.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.1);
      
      osc.connect(gainNode);
      gainNode.connect(audioCtx.destination);
      
      osc.start();
      osc.stop(audioCtx.currentTime + 0.1);
    } catch (e) {}
  }

  function spawnBug() {
    if (!gameRunning) return;

    const bugTypes = ['🐛', '🐜', '🐞', '🕷️'];
    const randomBug = bugTypes[Math.floor(Math.random() * bugTypes.length)];

    const bugEl = document.createElement('div');
    bugEl.className = 'squash-bug';
    bugEl.textContent = randomBug;

    // Randomize position
    const areaWidth = gamePlayArea.clientWidth;
    const areaHeight = gamePlayArea.clientHeight;

    // Leave a safety padding of 30px so bugs don't overflow the box
    const x = Math.max(10, Math.floor(Math.random() * (areaWidth - 40)));
    const y = Math.max(10, Math.floor(Math.random() * (areaHeight - 40)));

    bugEl.style.left = x + 'px';
    bugEl.style.top = y + 'px';

    // Click handler to squash
    bugEl.addEventListener('click', (e) => {
      e.stopPropagation();
      initAudio();
      
      // Play sound and trigger score
      playSquashSound();
      score += 1;
      gameScore.textContent = score < 10 ? '0' + score : score;

      // Squashed animation (Replace emoji with explosion splat 💥)
      bugEl.textContent = '💥';
      bugEl.style.animation = 'none';
      bugEl.style.pointerEvents = 'none';
      
      setTimeout(() => {
        if (bugEl.parentNode === gamePlayArea) {
          gamePlayArea.removeChild(bugEl);
        }
      }, 300);
    });

    gamePlayArea.appendChild(bugEl);

    // Automatically remove bug after 2 seconds if not squashed
    setTimeout(() => {
      if (bugEl.parentNode === gamePlayArea && bugEl.textContent !== '💥') {
        gamePlayArea.removeChild(bugEl);
      }
    }, 2000);
  }

  btnStartGame.addEventListener('click', () => {
    initAudio();
    score = 0;
    gameScore.textContent = '00';
    gameStartOverlay.style.display = 'none';
    gameRunning = true;
    
    // Clear any leftover bugs
    const existingBugs = gamePlayArea.querySelectorAll('.squash-bug');
    existingBugs.forEach(bug => bug.remove());

    // Status toggle in top header
    const statusText = document.getElementById('status-text');
    const statusDot = document.getElementById('status-dot');
    if (statusText && statusDot) {
      statusText.textContent = 'STATUS: COOKING CODE';
      statusDot.className = 'status-dot yellow';
    }

    // Spawn bugs on random frequency
    spawnInterval = setInterval(spawnBug, 1200);

    // Auto stop game after 20 seconds
    setTimeout(() => {
      stopGame();
    }, 20000);
  });

  function stopGame() {
    gameRunning = false;
    clearInterval(spawnInterval);
    gameStartOverlay.style.display = 'flex';
    
    // Update button text to display final score
    btnStartGame.textContent = `RESTART (SCORE: ${score})`;
    
    // Reset status indicator
    const statusText = document.getElementById('status-text');
    const statusDot = document.getElementById('status-dot');
    if (statusText && statusDot) {
      statusText.textContent = 'STATUS: AVAILABLE';
      statusDot.className = 'status-dot green';
    }

    // Clear remaining bugs
    const existingBugs = gamePlayArea.querySelectorAll('.squash-bug');
    existingBugs.forEach(bug => bug.remove());
  }


  /* ==========================================================================
     5. CONTACT FORM HANDLER WITH LOADER FEEDBACK
     ========================================================================== */
  const contactForm = document.getElementById('contact-form');
  const formStatus = document.getElementById('form-status');
  const btnSubmitMessage = document.getElementById('btn-submit-message');

  contactForm.addEventListener('submit', (e) => {
    e.preventDefault();
    initAudio();

    // Visual feedback
    btnSubmitMessage.disabled = true;
    const originalText = btnSubmitMessage.innerHTML;
    btnSubmitMessage.innerHTML = '<span>TRANSMITTING...</span>';
    formStatus.className = 'form-status';
    formStatus.textContent = 'Encoding packages for transmission...';

    // Simulate sending network latency
    setTimeout(() => {
      // Trigger a clean sound confirming send
      if (audioCtx) {
        try {
          const osc = audioCtx.createOscillator();
          const gainNode = audioCtx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(400, audioCtx.currentTime);
          osc.frequency.setValueAtTime(800, audioCtx.currentTime + 0.1);
          
          gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
          gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.25);
          
          osc.connect(gainNode);
          gainNode.connect(audioCtx.destination);
          
          osc.start();
          osc.stop(audioCtx.currentTime + 0.25);
        } catch (err) {}
      }

      formStatus.className = 'form-status success';
      formStatus.textContent = '>> SUCCESS: Transmission successfully beamed to Gautham!';
      
      // Reset button and inputs
      btnSubmitMessage.disabled = false;
      btnSubmitMessage.innerHTML = originalText;
      contactForm.reset();
      
      // Clear success text after 4 seconds
      setTimeout(() => {
        formStatus.textContent = '';
      }, 4000);
      
    }, 1800);
  });

});
