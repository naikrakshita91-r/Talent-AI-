import { runGroundTruthEvaluation, runLiveUnitTests } from '../server/modules/evaluation.ts';

async function main() {
  console.log('\n=== TalentAI Automated Unit & Integration Test Suite ===\n');
  const summary = await runLiveUnitTests();

  for (const t of summary.tests) {
    const badge = t.passed ? 'PASS' : 'FAIL';
    console.log(`[${badge}] (${t.suite}) ${t.name} — ${t.durationMs}ms`);
    console.log(`       ${t.details}`);
  }

  console.log(`\nTests Summary: ${summary.passed}/${summary.total} passed, ${summary.failed} failed.\n`);

  console.log('=== Ground-Truth Evaluation Metrics (Real PDF/DOCX Sample Dataset) ===\n');
  const evalReport = await runGroundTruthEvaluation();
  console.log(`Job Title:     ${evalReport.jobTitle}`);
  console.log(`Threshold:     >= ${evalReport.thresholdUsed}%`);
  console.log(`Weights:       TF-IDF ${(evalReport.weightsUsed.tfidf * 100).toFixed(0)}% / Skill ${(evalReport.weightsUsed.skill * 100).toFixed(0)}%`);
  console.log(`Precision:     ${evalReport.metrics.precision}%`);
  console.log(`Recall:        ${evalReport.metrics.recall}%`);
  console.log(`F1-Score:      ${evalReport.metrics.f1Score}%`);
  console.log(`Accuracy:      ${evalReport.metrics.accuracy}%`);
  console.log(`Field Acc.:    ${evalReport.metrics.fieldExtractionAccuracy.overall}% (Name ${evalReport.metrics.fieldExtractionAccuracy.name}%, Email ${evalReport.metrics.fieldExtractionAccuracy.email}%, Phone ${evalReport.metrics.fieldExtractionAccuracy.phone}%, Edu ${evalReport.metrics.fieldExtractionAccuracy.education}%, Skill Recall ${evalReport.metrics.fieldExtractionAccuracy.skillRecall}%)`);
  console.log(`Confusion:     TP=${evalReport.confusionMatrix.tp}, FP=${evalReport.confusionMatrix.fp}, FN=${evalReport.confusionMatrix.fn}, TN=${evalReport.confusionMatrix.tn}\n`);

  if (summary.failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Test runner crashed:', err);
  process.exit(1);
});
