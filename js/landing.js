/**
 * Portfolio motion and contribution calendars
 */
(function () {
  "use strict";

  const yearEl = document.getElementById("year");

  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  if ("IntersectionObserver" in window && "animate" in Element.prototype) {
    const activeReveals = new Map();
    const revealTargets = document.querySelectorAll(
      ".work-grid > .project-card, .tech-stack__grid > .tech-stack__group, .earlier-work > li, .contact"
    );
    const easing = getComputedStyle(document.documentElement).getPropertyValue("--ease").trim();

    const observer = new IntersectionObserver(function (entries) {
      const groupCounts = new Map();

      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;

        const target = entry.target;
        observer.unobserve(target);
        if (reducedMotion.matches || target.matches(":focus-within")) return;

        const group = target.parentElement;
        const order = groupCounts.get(group) || 0;
        groupCounts.set(group, order + 1);

        const contact = target.classList.contains("contact");
        const animation = target.animate(
          contact
            ? [{ opacity: 0.78, scale: 0.98 }, { opacity: 1, scale: 1 }]
            : [{ opacity: 0.78, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }],
          { duration: 380, delay: Math.min(order * 55, 165), easing, fill: "backwards" }
        );
        activeReveals.set(target, animation);
        animation.finished.then(
          () => activeReveals.delete(target),
          () => activeReveals.delete(target)
        );
      });
    }, { threshold: 0.12 });

    revealTargets.forEach(target => observer.observe(target));

    document.addEventListener("focusin", function (event) {
      activeReveals.forEach(function (animation, target) {
        if (target.contains(event.target)) animation.cancel();
      });
    });

    reducedMotion.addEventListener("change", function (event) {
      if (event.matches) activeReveals.forEach(animation => animation.cancel());
    });
  }

  function animateActivityDisclosure(activity) {
    if (!document.startViewTransition) return;

    let transition;
    let requestedOpen;
    const summary = activity.querySelector("summary");

    summary.addEventListener("click", function (event) {
      if (event.defaultPrevented) return;
      if (reducedMotion.matches && !transition) return;
      event.preventDefault();

      requestedOpen = !(transition ? requestedOpen : activity.open);
      if (transition) {
        transition.skipTransition();
        activity.open = requestedOpen;
        return;
      }

      transition = document.startViewTransition(function () {
        activity.open = requestedOpen;
      });
      // A skipped transition can reject ready while the disclosure still updates.
      transition.ready.catch(() => {});
      transition.finished.finally(function () {
        transition = undefined;
      }).catch(() => {});
    });

    reducedMotion.addEventListener("change", function (event) {
      if (event.matches) transition?.skipTransition();
    });
  }

  function setupContributionCalendar(container) {
    const username = container.dataset.githubAccount;
    const yearSelect = container.querySelector("[data-github-year]");
    const calendar = container.querySelector("[data-github-calendar]");
    const monthLabels = container.querySelector("[data-github-months]");
    const total = container.querySelector("[data-github-total]");
    const activityLink = container.querySelector("[data-github-history-link]");
    if (!username || !yearSelect || !calendar || !total) return;

    const currentYear = new Date().getFullYear();

    function addYearOption(year) {
      const option = document.createElement("option");
      option.value = String(year);
      option.textContent = String(year);
      yearSelect.appendChild(option);
    }

    async function loadContributions(year) {
      total.textContent = `Loading ${year} contributions…`;
      calendar.replaceChildren();
      if (monthLabels) monthLabels.replaceChildren();
      if (activityLink) {
        activityLink.href = `https://github.com/${username}?tab=overview&from=${year}-01-01&to=${year}-12-31`;
      }

      try {
        const response = await fetch(`https://github-contributions-api.jogruber.de/v4/${username}?y=${year}`);
        if (!response.ok) throw new Error(`Contribution request failed for ${username}`);
        const data = await response.json();
        const days = data.contributions || [];

        if (days.length) {
          const leadingDays = new Date(`${days[0].date}T00:00:00Z`).getUTCDay();
          for (let index = 0; index < leadingDays; index += 1) {
            const empty = document.createElement("span");
            empty.className = "github-calendar__day github-calendar__day--empty";
            calendar.appendChild(empty);
          }
        }

        days.forEach(function (day) {
          const cell = document.createElement("span");
          cell.className = "github-calendar__day";
          cell.dataset.level = String(day.level);
          cell.title = `${day.count} contribution${day.count === 1 ? "" : "s"} on ${day.date}`;
          calendar.appendChild(cell);
        });

        if (monthLabels && days.length) {
          const leadingDays = new Date(`${days[0].date}T00:00:00Z`).getUTCDay();
          days.forEach(function (day, index) {
            const date = new Date(`${day.date}T00:00:00Z`);
            if (date.getUTCDate() === 1) {
              const label = document.createElement("span");
              label.textContent = date.toLocaleString("en", { month: "short", timeZone: "UTC" });
              label.style.gridColumn = String(Math.floor((leadingDays + index) / 7) + 1);
              monthLabels.appendChild(label);
            }
          });
        }

        const count = data.total && data.total[String(year)] !== undefined ? data.total[String(year)] : 0;
        total.textContent = `${count} contribution${count === 1 ? "" : "s"} in ${year}`;
        calendar.setAttribute("aria-label", `${count} GitHub contributions by ${username} in ${year}`);
      } catch (error) {
        total.textContent = "Contribution data is temporarily unavailable.";
        calendar.setAttribute("aria-label", "GitHub contribution data unavailable");
      }
    }

    yearSelect.addEventListener("change", function () {
      loadContributions(yearSelect.value);
    });

    async function initializeYears() {
      let years = [];
      try {
        const response = await fetch(`https://github-contributions-api.jogruber.de/v4/${username}?y=all`);
        if (!response.ok) throw new Error(`Contribution-year request failed for ${username}`);
        const data = await response.json();
        const totalYears = Object.keys(data.total || {});
        const contributionYears = (data.contributions || []).map(function (day) {
          return day.date.slice(0, 4);
        });
        years = Array.from(new Set(totalYears.concat(contributionYears)))
          .map(Number)
          .filter(function (year) { return Number.isInteger(year) && year <= currentYear; })
          .sort(function (a, b) { return b - a; });
      } catch (error) {
        const fallbackStartYear = username === "RSDRumilC" ? currentYear : 2022;
        for (let year = currentYear; year >= fallbackStartYear; year -= 1) years.push(year);
      }

      if (!years.length) years = [currentYear];
      years.forEach(addYearOption);
      loadContributions(String(years[0]));
    }

    initializeYears();
  }

  const activity = document.getElementById("github-activity");

  if (activity) {
    animateActivityDisclosure(activity);

    function loadCalendarsWhenOpen() {
      if (!activity.open) return;

      activity.removeEventListener("toggle", loadCalendarsWhenOpen);
      activity.querySelectorAll("[data-github-account]").forEach(setupContributionCalendar);
    }

    activity.addEventListener("toggle", loadCalendarsWhenOpen);
    loadCalendarsWhenOpen();
  }
})();
