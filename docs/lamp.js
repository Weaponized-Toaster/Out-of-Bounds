// The light at the top of the page. About once every four minutes, like the ones in Level 0. One short dip, and never
// for anyone who has asked their device for less motion.
const lamp = document.querySelector(".lamp");
const still = matchMedia("(prefers-reduced-motion: reduce)");
function wait() {
  setTimeout(() => {
    if (!still.matches) {
      lamp.classList.add("out");
      setTimeout(() => lamp.classList.remove("out"), 140);
    }
    wait();
  }, (150 + Math.random() * 180) * 1000);
}
wait();
