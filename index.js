 function saveName() 
 {
      const name = document.getElementById('studentName').value.trim();
      if (name) {
        localStorage.setItem('playerName', name);
        window.location.href = 'bot.html'; // second page
      } else {
        alert('Please enter your name');
      }
    }
