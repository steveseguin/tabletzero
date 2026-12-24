import assert from 'node:assert/strict';
import fs from 'node:fs';

// Exercise real browser FormData and downloaded JSON. Direct intake stays disabled.
export async function checkIntakeExport(page) {
    assert.equal(await page.locator('#send-intake').isDisabled(), true, 'Direct intake enabled without configured backend');
    await page.locator('[name="title"]').fill('Test philosophy');
    await page.locator('[name="author"]').fill('Synthetic operator');
    await page.locator('[name="body"]').fill('An example philosophical submission with sufficient explanatory text and careful uncertainty.');
    await page.locator('[name="consent"]').check();
    const choice = page.locator('#intake-authorship');
    const aiDetails = page.locator('#ai-details');
    const form = page.locator('#intake-form');
    const fields = {model:'Synthetic model',model_version:'fixture version',prompt:'Synthetic prompt',editing:'Synthetic revisions'};
    async function exportDraft() {
        const pending = page.waitForEvent('download');
        await page.locator('#export-json').click();
        const download = await pending;
        assert.equal(download.suggestedFilename(), 'tabletzero-contribution.json');
        const payload = JSON.parse(fs.readFileSync(await download.path(),'utf8'));
        await download.delete();
        assert.equal(payload.consent,true);
        assert.equal(payload.title,'Test philosophy');
        assert.equal(payload.note,'Locally downloaded. Not submitted or reviewed.');
        return payload;
    }
    function assertAI(payload, expected) {
        for (const [name,value] of Object.entries(fields))
            assert.equal(payload[name], expected ? value : '', 'Hidden or mismatched AI field: '+name);
    }
    assert.equal(await aiDetails.isHidden(), true);
    assert.equal(await form.evaluate(el=>el.checkValidity()), true);
    const initial = await exportDraft();
    assert.equal(initial.authorship,'human'); assertAI(initial,false);

    await choice.selectOption('human_ai');
    assert.equal(await aiDetails.isVisible(),true);
    assert.equal(await form.evaluate(el=>el.checkValidity()),false,'Missing AI disclosure must still be invalid');
    for (const [name,value] of Object.entries(fields)) await page.locator('[name="'+name+'"]').fill(value);
    assert.equal(await form.evaluate(el=>el.checkValidity()),true);
    const collaborative=await exportDraft();
    assert.equal(collaborative.authorship,'human_ai'); assertAI(collaborative,true);

    await choice.selectOption('human');
    assert.equal(await aiDetails.isHidden(),true);
    assert.equal(await form.evaluate(el=>el.checkValidity()),true);
    const human=await exportDraft();
    assert.equal(human.authorship,'human'); assertAI(human,false);

    await choice.selectOption('ai_generated');
    assert.equal(await aiDetails.isVisible(),true);
    assert.equal(await form.evaluate(el=>el.checkValidity()),true,'Switching back must restore draft disclosure');
    const ai=await exportDraft();
    assert.equal(ai.authorship,'ai_generated'); assertAI(ai,true);
    assert.equal(await page.locator('#send-intake').isDisabled(),true);
}
