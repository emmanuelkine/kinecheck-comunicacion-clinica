import fs from "node:fs";
import assert from "node:assert/strict";

const read = (path) => fs.readFileSync(path, "utf8");


const home = read("index.html");
assert.match(home, /CERTIFICACIÓN OTEC EN PREPARACIÓN/);
assert.match(home, /certificación OTEC todavía no activa/i);
assert.match(home, /no son cursos SENCE/i);
assert.doesNotMatch(home, /Tu aprendizaje también puede certificarse/);

const certificationInfo = read("certificacion/index.html");
assert.match(certificationInfo, /evaluación académica interna KineCheck está activa/i);
assert.match(certificationInfo, /KineCheck Clínico/);
assert.match(certificationInfo, /Ejercicio Terapéutico/);

const lab = read("lab/index.html");
assert.match(lab, /En preparación/i);
assert.doesNotMatch(lab, /<script\s+src="\.\/app\.js"/i);
assert.match(lab, /noindex,nofollow/i);

const exerciseRoute = read("academy/ejercicio-terapeutico/index.html");
assert.match(exerciseRoute, /academic-progress-sync-v1\.js\?v=20261003-route1/);
const exerciseSync = read("academy/ejercicio-terapeutico/academic-progress-sync-v1.js");
assert.match(exerciseSync, /kinecheck-exercise-progress/);
assert.match(exerciseSync, /routeComplete/);
assert.match(exerciseSync, /learning_progress/);

const assessmentUi = read("academy/academic-assessment-status-v1.js");
assert.match(assessmentUi, /Completa primero el recorrido/);
assert.match(assessmentUi, /Finalización académica consolidada/);

const exercise = read("productos/ejercicio-terapeutico/index.html");
assert.match(exercise, /Carga académica auditada: 6 h/);
assert.match(exercise, /15 ítems/);
assert.match(exercise, /80 %/);
assert.match(exercise, /course-certification-status-v1\.js\?v=20261003-dashboard1/);

const cert = read("productos/course-certification-status-v1.js");
assert.match(cert, /"ejercicio-terapeutico": "Ejercicio Terapéutico"/);
assert.doesNotMatch(cert, /"banderas-clinicas"/);
assert.match(cert, /OTEC en preparación/);
assert.match(cert, /no es SENCE/i);

const academy = read("academy/academy-v39.js");
assert.match(academy, /course\.status === "preparing" \? "Versión en desarrollo" : "Acceso KineCheck"/);

const academyHtml = read("academy/index.html");
const versionMatches = [...academyHtml.matchAll(/20261218-render-stability1/g)];
assert.ok(versionMatches.length >= 15, "Academy direct assets must share the new cache version");
assert.doesNotMatch(academyHtml, /20261002-final-assessment1|20261003-route-hardening1/);

const sitemap = read("sitemap.xml");
assert.match(sitemap, /productos\/dolor-musculoesqueletico\//);
assert.match(sitemap, /productos\/ejercicio-terapeutico\//);

const pack = read("docs/academic/programas-otec/programas-kinecheck-v1-2026-10-01.md");
assert.match(pack, /ocho cursos/i);
assert.match(pack, /# 8\. Ejercicio Terapéutico/);
assert.match(pack, /certificación OTEC permanecerá desactivada/i);

console.log("KineCheck dashboard closeout source checks: OK");
