(function () {
  var form = document.getElementById("contact-form");
  if (!form) return;

  var steps = Array.prototype.slice.call(form.querySelectorAll(".form-step"));
  var totalSteps = steps.length;
  var currentStep = 1;

  var progressWrapper = document.getElementById("wizard-progress");
  var progressBar = document.getElementById("wizard-progress-bar");
  var progressCurrent = document.getElementById("wizard-progress-current");
  var prevBtn = document.getElementById("wizard-prev");
  var nextBtn = document.getElementById("wizard-next");
  var statusEl = document.getElementById("form-status");

  function stepEl(n) {
    return steps[n - 1];
  }

  function clearError(step) {
    var errorEl = step.querySelector(".form-error");
    if (errorEl) errorEl.textContent = "";
  }

  function setError(step, message) {
    var errorEl = step.querySelector(".form-error");
    if (errorEl) errorEl.textContent = message;
  }

  function validateStep(n) {
    var step = stepEl(n);
    clearError(step);

    if (n === 1) {
      if (!step.querySelector('input[name="tipo"]:checked')) {
        setError(step, "Selecciona una opción para continuar.");
        return false;
      }
      return true;
    }

    if (n === 2) {
      var nombre = step.querySelector("#nombre");
      if (!nombre.value.trim()) {
        setError(step, "Este campo es obligatorio.");
        nombre.focus();
        return false;
      }
      return true;
    }

    if (n === 3) {
      var objetivo = step.querySelector("#objetivo");
      if (!objetivo.value.trim()) {
        setError(step, "Cuéntanos brevemente tu objetivo.");
        objetivo.focus();
        return false;
      }
      return true;
    }

    if (n === 4) {
      if (step.querySelectorAll('input[name="servicios"]:checked').length === 0) {
        setError(step, "Selecciona al menos un servicio.");
        return false;
      }
      return true;
    }

    if (n === 5) {
      if (step.querySelectorAll('input[name="presencia"]:checked').length === 0) {
        setError(step, "Selecciona al menos una opción.");
        return false;
      }
      return true;
    }

    if (n === 6) {
      var sector = step.querySelector("#sector");
      if (!sector.value.trim()) {
        setError(step, "Este campo es obligatorio.");
        sector.focus();
        return false;
      }
      return true;
    }

    if (n === 7) {
      return true;
    }

    if (n === 8) {
      var email = step.querySelector("#email");
      var telefono = step.querySelector("#telefono");
      var hasEmail = email.value.trim() !== "" && email.checkValidity();
      var hasPhone = telefono.value.trim() !== "";

      if (email.value.trim() !== "" && !email.checkValidity()) {
        setError(step, "Revisa el formato del email.");
        email.focus();
        return false;
      }
      if (!hasEmail && !hasPhone) {
        setError(step, "Indica un email o un teléfono de contacto.");
        email.focus();
        return false;
      }
      return true;
    }

    if (n === 9) {
      var checkbox = step.querySelector("#acepto-politica");
      if (!checkbox.checked) {
        setError(step, "Debes aceptar las políticas de privacidad para continuar.");
        checkbox.focus();
        return false;
      }
      return true;
    }

    return true;
  }

  function showStep(n) {
    steps.forEach(function (step) {
      step.hidden = Number(step.dataset.step) !== n;
    });

    prevBtn.disabled = n === 1;
    prevBtn.style.visibility = n === 1 ? "hidden" : "visible";
    nextBtn.textContent = n === totalSteps ? "Enviar solicitud" : "Siguiente";

    var percent = (n / totalSteps) * 100;
    progressBar.style.width = percent + "%";
    progressWrapper.setAttribute("aria-valuenow", String(n));
    progressCurrent.textContent = String(n);

    var legend = stepEl(n).querySelector("legend");
    if (legend) {
      legend.setAttribute("tabindex", "-1");
      legend.focus();
    }
  }

  prevBtn.addEventListener("click", function () {
    if (currentStep > 1) {
      currentStep -= 1;
      showStep(currentStep);
    }
  });

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!validateStep(currentStep)) return;

    if (currentStep < totalSteps) {
      currentStep += 1;
      showStep(currentStep);
      return;
    }

    submitForm();
  });

  function submitForm() {
    nextBtn.disabled = true;
    nextBtn.textContent = "Enviando…";
    statusEl.hidden = true;
    statusEl.textContent = "";
    statusEl.className = "form-status";

    var formData = new FormData(form);

    var servicios = Array.prototype.slice
      .call(form.querySelectorAll('input[name="servicios"]:checked'))
      .map(function (input) {
        return input.value;
      });
    formData.delete("servicios");
    formData.set("servicios", servicios.join(", "));

    var presencia = Array.prototype.slice
      .call(form.querySelectorAll('input[name="presencia"]:checked'))
      .map(function (input) {
        return input.value;
      });
    formData.delete("presencia");
    formData.set("presencia", presencia.join(", "));

    fetch("https://api.web3forms.com/submit", {
      method: "POST",
      headers: { Accept: "application/json" },
      body: formData,
    })
      .then(function (response) {
        return response.json();
      })
      .then(function (data) {
        if (data.success) {
          showSuccess();
        } else {
          showSubmitError();
        }
      })
      .catch(function () {
        showSubmitError();
      });
  }

  function showSuccess() {
    form.querySelectorAll(".form-step, .wizard-nav").forEach(function (el) {
      el.hidden = true;
    });
    document.getElementById("wizard-progress-wrap").hidden = true;

    statusEl.hidden = false;
    statusEl.textContent = "¡Gracias! Te responderemos pronto.";
    statusEl.className = "form-status form-status--success";
    statusEl.focus();
  }

  function showSubmitError() {
    nextBtn.disabled = false;
    nextBtn.textContent = "Enviar solicitud";
    statusEl.hidden = false;
    statusEl.textContent =
      "Hubo un problema, inténtalo de nuevo o escríbenos a info@crecentiadigital.com.";
    statusEl.className = "form-status form-status--error";
    statusEl.focus();
  }

  showStep(currentStep);
})();
