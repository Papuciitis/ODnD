function main(workbook: ExcelScript.Workbook) {
  // ============================================================
  // CONFIGURATION
  // ============================================================

  const OUTPUT_SHEET_NAME = "Traceability List";
  const SYNONYM_TABLE_NAME = "tblMaterialSynonyms";
  const SPLIT_MERGES_BY_PRINT_PAGE = false;

  // ============================================================
  // PRINT PAGINATION CONFIGURATION
  // ============================================================

  // Based on the actual print layout you observed.
  // Page 1: 49 data rows
  // Page 2 onward: 48 data rows per page

  const FIRST_PAGE_DATA_ROWS = 45;
  const SUBSEQUENT_PAGE_DATA_ROWS = 52;

  const SOURCE_TABLES = [
    {
      tableName: "qGetCuttingMaterialData",
      materialColumn: "material",
      batchColumn: "batch nr",
      traceabilityColumn: "traceability nr",
      partTypeColumn: "part type",
      partIDColumn: "part id",
      linkColumn: "SheetLink",
    },
    {
      tableName: "qGetVacuumMaterialData",
      materialColumn: "material name",
      batchColumn: "batch",
      traceabilityColumn: "traceability nr",
      partTypeColumn: "part type",
      partIDColumn: "part id",
      linkColumn: "SheetLink",
    },
    {
      tableName: "qGetHardeningMaterialData",
      materialColumn: "material name",
      batchColumn: "batch",
      traceabilityColumn: "traceability nr",
      partTypeColumn: "part type",
      partIDColumn: "part id",
      linkColumn: "SheetLink",
    }
  ];

  // ============================================================
  // HELPERS
  // ============================================================

  function toText(value: unknown): string {
    if (value === null || value === undefined) return "";
    return String(value).trim();
  }

  // Batch numbers are identifiers, not numeric quantities.
  // Read as displayed text and remove a literal leading apostrophe
  // if one is actually included in the cell's value.
  function cleanBatch(value: unknown): string {
    let batch = toText(value);

    if (batch.startsWith("'")) {
      batch = batch.substring(1);
    }

    return batch.trim();
  }

  function cleanMaterial(value: unknown): string {
    let material = toText(value);

    if (
      material.startsWith("(") &&
      material.endsWith(")") &&
      material.length > 2
    ) {
      material = material.substring(1, material.length - 1).trim();
    }

    return material;
  }

  function normalizeMaterial(value: unknown): string {
    return cleanMaterial(value)
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim();
  }

  function normalizeHeader(value: unknown): string {
    return toText(value)
      .toLowerCase()
      .replace(/\./g, "")
      .replace(/\s+/g, " ");
  }

  function getColumnIndex(
    headers: string[],
    requiredColumn: string
  ): number {
    const target = normalizeHeader(requiredColumn);

    return headers.findIndex(
      h => normalizeHeader(h) === target
    );
  }

  function loadMaterialPriority(
    workbook: ExcelScript.Workbook
  ): string[] {
    const priority: string[] = [];

    try {
      const namedItem = workbook.getNamedItem("material_priority");

      if (namedItem) {
        const values = namedItem.getRange().getTexts();

        for (const row of values) {
          const name = toText(row[0]);

          if (name && name.toLowerCase() !== "material name") {
            priority.push(cleanMaterial(name));
          }
        }

        return priority;
      }
    } catch { }

    try {
      const table = workbook.getTable("material_priority");
      const data = table.getRangeBetweenHeaderAndTotal().getTexts();

      for (const row of data) {
        const name = toText(row[0]);

        if (name) {
          priority.push(cleanMaterial(name));
        }
      }
    } catch {
      console.log(
        "material_priority named range/table not found – using normal sorting"
      );
    }

    return priority;
  }

  // ============================================================
  // GENERATE LINKS CONFIGURATION
  // ============================================================

  let GENERATE_LINKS = false;

  try {
    const utilSheet = workbook.getWorksheet("util_data");
    const flagValue = utilSheet.getRange("B2").getValue();

    GENERATE_LINKS =
      String(flagValue).trim().toUpperCase() === "TRUE";

  } catch {
    GENERATE_LINKS = false;
  }

  console.log(`Generate hyperlinks: ${GENERATE_LINKS}`);

  // ============================================================
  // LOAD MATERIAL SYNONYMS
  // ============================================================

  const synonymMap = new Map<string, string>();
  let synonymTableFound = false;

  try {
    const synonymTable = workbook.getTable(SYNONYM_TABLE_NAME);
    synonymTableFound = true;

    const synonymHeaders = synonymTable
      .getHeaderRowRange()
      .getValues()[0]
      .map(cell => toText(cell));

    const synonymData = synonymTable
      .getRangeBetweenHeaderAndTotal()
      .getValues();

    if (synonymHeaders.length < 2) {
      console.log(
        "Synonym table must have a base-name column " +
        "and at least one synonym column."
      );
    } else {
      for (const row of synonymData) {
        const baseName = cleanMaterial(row[0]);

        if (baseName === "") continue;

        const normalizedBase = normalizeMaterial(baseName);

        synonymMap.set(normalizedBase, baseName);

        for (let c = 1; c < row.length; c++) {
          const synonym = cleanMaterial(row[c]);

          if (synonym === "") continue;

          const normalizedSynonym = normalizeMaterial(synonym);

          if (normalizedSynonym === "") continue;

          const existingBase = synonymMap.get(normalizedSynonym);

          if (
            existingBase !== undefined &&
            normalizeMaterial(existingBase) !== normalizedBase
          ) {
            console.log(
              `WARNING: Synonym "${synonym}" is assigned ` +
              `to both "${existingBase}" and "${baseName}". ` +
              `Keeping the first mapping.`
            );

            continue;
          }

          synonymMap.set(normalizedSynonym, baseName);
        }
      }
    }
  } catch {
    console.log(
      `Synonym table "${SYNONYM_TABLE_NAME}" not found or unreadable. ` +
      `Materials will be used without synonym mapping.`
    );
  }

  function resolveMaterial(value: unknown): string {
    const cleaned = cleanMaterial(value);

    if (cleaned === "") return "";

    const normalized = normalizeMaterial(cleaned);
    const canonical = synonymMap.get(normalized);

    return canonical !== undefined ? canonical : cleaned;
  }

  console.log(
    `Synonym table loaded: ${synonymTableFound}. ` +
    `${synonymMap.size} material names/aliases registered.`
  );

  const materialPriority = loadMaterialPriority(workbook);

  console.log(`Loaded ${materialPriority.length} priority materials`);

  // ============================================================
  // COLLECT + DEDUPLICATE DATA
  // ============================================================

  type HyperlinkTarget = {
    address: string;
    documentReference: string;
  };

  type MaterialRecord = {
    material: string;
    batch: string;
    traceability: string;
    partType: string;
    partID: string;
    sourceLink: HyperlinkTarget;
  };

  const uniqueKeys = new Set<string>();
  const records: MaterialRecord[] = [];

  // ============================================================
  // PROCESS SOURCE TABLES
  // ============================================================

  for (const source of SOURCE_TABLES) {
    let table: ExcelScript.Table;

    try {
      table = workbook.getTable(source.tableName);
    } catch {
      console.log(`Table not found: ${source.tableName}`);
      continue;
    }

    const headers = table
      .getHeaderRowRange()
      .getValues()[0]
      .map(cell => toText(cell));

    const linkIndex = getColumnIndex(headers, source.linkColumn);
    const materialIndex = getColumnIndex(headers, source.materialColumn);
    const batchIndex = getColumnIndex(headers, source.batchColumn);
    const traceabilityIndex = getColumnIndex(headers, source.traceabilityColumn);
    const partTypeIndex = getColumnIndex(headers, source.partTypeColumn);
    const partIDIndex = getColumnIndex(headers, source.partIDColumn);

    if (
      [
        materialIndex,
        batchIndex,
        traceabilityIndex,
        partTypeIndex,
        partIDIndex,
        linkIndex
      ].some(i => i < 0)
    ) {
      console.log(`Skipping ${source.tableName} – missing columns`);
      continue;
    }

    const dataRange = table.getRangeBetweenHeaderAndTotal();

    // Read underlying values for other fields.
    const data = dataRange.getValues();

    // Read displayed text separately.
    // This is especially important for batch identifiers with leading zeros.
    const displayData = dataRange.getTexts();

    // ============================================================
    // READ HYPERLINKS - KEEP ADDRESS AND REFERENCE SEPARATE
    // ============================================================

    const sourceLinks: HyperlinkTarget[] = [];

    for (let i = 0; i < data.length; i++) {
      let target: HyperlinkTarget = {
        address: "",
        documentReference: ""
      };

      try {
        const linkCell = dataRange.getCell(i, linkIndex);
        const hyperlink = linkCell.getHyperlink();

        if (hyperlink) {
          target = {
            address: hyperlink.address || "",
            documentReference:
              (hyperlink.documentReference || "").replace(/^#/, "")
          };
        }
      } catch (error) {
        console.log(
          `Could not read hyperlink from ${source.tableName}, ` +
          `row ${i + 1}: ${String(error)}`
        );
      }

      sourceLinks.push(target);
    }

    // ============================================================
    // PROCESS EACH SOURCE ROW
    // ============================================================

    for (let rowIndex = 0; rowIndex < data.length; rowIndex++) {
      const row = data[rowIndex];

      const material = resolveMaterial(row[materialIndex]);

      // IMPORTANT:
      // Batch is read from displayed text, not the underlying value.
      // This preserves leading zeros where Excel displays them.
      const batch = cleanBatch(displayData[rowIndex][batchIndex]);

      const traceability = toText(row[traceabilityIndex]);
      const partType = toText(row[partTypeIndex]);
      const partID = toText(row[partIDIndex]);

      const sourceLink = sourceLinks[rowIndex] || {
        address: "",
        documentReference: ""
      };

      // ----------------------------------------------------------
      // EMPTY MATERIAL / BATCH CHECK
      // ----------------------------------------------------------

      if (!material || !batch) {
        continue;
      }

      // ----------------------------------------------------------
      // BUILD RECORD + DEDUPLICATION KEY
      // ----------------------------------------------------------

      const record: MaterialRecord = {
        material,
        batch,
        traceability,
        partType,
        partID,
        sourceLink
      };

      const key = [
        normalizeMaterial(record.material),
        record.batch,
        record.traceability,
        record.partType,
        record.partID
      ].join("|");

      // ----------------------------------------------------------
      // DUPLICATE CHECK
      // ----------------------------------------------------------

      if (uniqueKeys.has(key)) {
        continue;
      }

      // ----------------------------------------------------------
      // ACCEPT RECORD
      // ----------------------------------------------------------

      uniqueKeys.add(key);
      records.push(record);
    }
  }

  // ============================================================
  // PRIORITY + NORMAL SORT
  // ============================================================

  function getPriorityIndex(material: string): number {
    const normalized = normalizeMaterial(material);

    const index = materialPriority.findIndex(
      p => normalizeMaterial(p) === normalized
    );

    return index === -1 ? 9999 : index;
  }

  records.sort((a, b) => {
    const priorityDiff =
      getPriorityIndex(a.material) -
      getPriorityIndex(b.material);

    if (priorityDiff !== 0) return priorityDiff;

    return (
      a.material.localeCompare(
        b.material,
        undefined,
        { sensitivity: "base", numeric: true }
      ) ||
      a.batch.localeCompare(
        b.batch,
        undefined,
        { sensitivity: "base", numeric: true }
      ) ||
      a.traceability.localeCompare(
        b.traceability,
        undefined,
        { sensitivity: "base", numeric: true }
      ) ||
      a.partType.localeCompare(
        b.partType,
        undefined,
        { sensitivity: "base", numeric: true }
      ) ||
      a.partID.localeCompare(
        b.partID,
        undefined,
        { sensitivity: "base", numeric: true }
      )
    );
  });

  // ============================================================
  // ASSIGN MATERIAL NUMBERS
  // ============================================================

  let currentMaterial = "";
  let currentNr = 0;

  const outputRows: (string | number)[][] = [];
  const outputLinks: HyperlinkTarget[] = [];

  for (const r of records) {
    if (
      normalizeMaterial(r.material) !==
      normalizeMaterial(currentMaterial)
    ) {
      currentNr++;
      currentMaterial = r.material;
    }

    outputRows.push([
      currentNr,
      r.material,
      r.batch,
      r.traceability,
      r.partType,
      r.partID
    ]);

    outputLinks.push(r.sourceLink);
  }

  // ============================================================
  // CREATE / RESET OUTPUT SHEET
  // ============================================================

  let sheet = workbook.getWorksheet(OUTPUT_SHEET_NAME);

  if (sheet) {
    sheet.delete();
  }

  sheet = workbook.addWorksheet(OUTPUT_SHEET_NAME);

  // ============================================================
  // BOILERPLATE
  // ============================================================

  const titleRange = sheet.getRange("A1:E5");
  titleRange.merge();

  titleRange.setValue(
    "IDENTIFICATION AND TRACEABILITY LIST (SALDUS)"
  );

  titleRange.getFormat().setHorizontalAlignment(
    ExcelScript.HorizontalAlignment.center
  );

  titleRange.getFormat().setVerticalAlignment(
    ExcelScript.VerticalAlignment.center
  );

  titleRange.getFormat().getFont().setBold(true);
  titleRange.getFormat().getFont().setSize(18);

  const docInfo = [
    ["Doc. No. NP 4230 E"],
    ["Issue: C"],
    ["Approved by: MM"],
    ["Date: 04.09.2023"],
    ["Page: 1 of 7"]
  ];

  sheet.getRange("F1:F5").setValues(docInfo);

  sheet.getRange("F1:F5")
    .getFormat()
    .setHorizontalAlignment(
      ExcelScript.HorizontalAlignment.right
    );

  sheet.getRange("F1:F5")
    .getFormat()
    .getFont()
    .setBold(true);

  sheet.getRange("F1:F5")
    .getFormat()
    .getFont()
    .setSize(9);

  sheet.getRange("A6:E6").merge();
  sheet.getRange("A6").setValue("Client: <replace>");

  sheet.getRange("A7:E7").merge();
  sheet.getRange("A7").setValue("Project: <replace>");

  sheet.getRange("A6:A7")
    .getFormat()
    .getFont()
    .setBold(true);

  // ============================================================
  // HEADERS
  // ============================================================

  const headers = [[
    "Nr",
    "Material",
    "Batch nr.",
    "Traceability nr.",
    "Part type",
    "Part ID"
  ]];

  const headerRange = sheet.getRange("A8:F8");

  headerRange.setValues(headers);

  headerRange.getFormat().getFont().setBold(true);

  headerRange.getFormat().setHorizontalAlignment(
    ExcelScript.HorizontalAlignment.center
  );

  headerRange.getFormat().setVerticalAlignment(
    ExcelScript.VerticalAlignment.center
  );

  headerRange.getFormat().setRowHeight(30);
  headerRange.getFormat().getFill().setColor("D9E2F3");

  // ============================================================
  // DATA
  // ============================================================

  if (outputRows.length > 0) {
    const dataRange = sheet.getRangeByIndexes(
      8,
      0,
      outputRows.length,
      6
    );

    // Format Batch column (C) as Text BEFORE writing.
    const batchOutputRange = sheet.getRangeByIndexes(
      8,
      2,
      outputRows.length,
      1
    );

    batchOutputRange.setNumberFormat("@");

    // Write the complete output.
    dataRange.setValues(outputRows);

    // ============================================================
    // MAIN TABLE DATA FORMATTING ONLY (ROWS 9 AND BELOW)
    // ============================================================

    // B and C: shrink text to fit
    sheet.getRangeByIndexes(
      8,
      1,
      outputRows.length,
      2
    ).getFormat().setShrinkToFit(true);

    // D, E and F: font size 10
    sheet.getRangeByIndexes(
      8,
      3,
      outputRows.length,
      3
    ).getFormat().getFont().setSize(10);

    // ============================================================
    // TRACEABILITY LINKS
    // Column D = Traceability nr.
    // IMPORTANT: address and documentReference remain separate.
    // ============================================================

    for (let i = 0; i < outputRows.length; i++) {
      const traceabilityCell = sheet.getRangeByIndexes(
        8 + i,
        3,
        1,
        1
      );

      const link = outputLinks[i];

    if (
        GENERATE_LINKS &&
        link &&
        link.address.trim() !== ""
    ) {
        traceabilityCell.setHyperlink({
        address: link.address,
        documentReference: link.documentReference,
        textToDisplay: String(outputRows[i][3]),
        screenTip: "Open source traceability record"
        });
    }

    dataRange.getFormat().setHorizontalAlignment(
      ExcelScript.HorizontalAlignment.center
    );

    dataRange.getFormat().setVerticalAlignment(
      ExcelScript.VerticalAlignment.center
    );
  }

  // ============================================================
  // PAGE-AWARE VERTICAL MERGES (MATERIAL + BATCH)
  // ============================================================
  //
  // Fixed pagination based on observed print layout:
  //
  // Page 1: 49 data rows
  // Page 2: 48 data rows
  // Page 3: 48 data rows
  // Page 4: 48 data rows
  // ...and so on.
  //
  // Page 1 is different because it includes the full boilerplate.
  // Subsequent pages repeat the table header, reducing capacity
  // by approximately two data-row heights.
  //
  // Each material/batch merge is restricted to its page segment.
  // If a group continues on another page, it is merged again
  // independently on that page.
  // ============================================================


  // ============================================================
  // VERTICAL MERGES (MATERIAL + BATCH)
  // ============================================================

  if (outputRows.length > 0) {

    // ----------------------------------------------------------
    // MERGE CONSECUTIVE VALUES
    // ----------------------------------------------------------

    function mergeWithinRange(
      columnIndex: number,
      rangeStart: number,
      rangeEnd: number
    ) {
      let startRow = rangeStart;

      for (
        let i = rangeStart + 1;
        i <= rangeEnd + 1;
        i++
      ) {
        const isLast = i > rangeEnd;

        const currentValue = isLast
          ? null
          : outputRows[i][columnIndex];

        const previousValue =
          outputRows[i - 1][columnIndex];

        // Batch merges must respect material boundaries.
        const materialChangedForBatch =
          columnIndex === 2 &&
          !isLast &&
          outputRows[i][1] !== outputRows[i - 1][1];

        if (
          isLast ||
          currentValue !== previousValue ||
          materialChangedForBatch
        ) {
          const mergeStart = 8 + startRow;
          const mergeEnd = 8 + i - 1;

          if (mergeEnd > mergeStart) {
            const range = sheet.getRangeByIndexes(
              mergeStart,
              columnIndex,
              mergeEnd - mergeStart + 1,
              1
            );

            range.merge();

            range.getFormat().setVerticalAlignment(
              ExcelScript.VerticalAlignment.center
            );

            range.getFormat().setHorizontalAlignment(
              ExcelScript.HorizontalAlignment.center
            );
          }

          startRow = i;
        }
      }
    }

    // ----------------------------------------------------------
    // OPTION 1: PAGE-AWARE MERGING
    // ----------------------------------------------------------

    if (SPLIT_MERGES_BY_PRINT_PAGE) {

      type PageSegment = {
        start: number;
        end: number;
      };

      const pageSegments: PageSegment[] = [];

      let currentDataRow = 0;

      // First page
      const firstPageEnd = Math.min(
        outputRows.length - 1,
        FIRST_PAGE_DATA_ROWS - 1
      );

      pageSegments.push({
        start: 0,
        end: firstPageEnd
      });

      currentDataRow = firstPageEnd + 1;

      // Subsequent pages
      while (currentDataRow < outputRows.length) {

        const pageEnd = Math.min(
          outputRows.length - 1,
          currentDataRow + SUBSEQUENT_PAGE_DATA_ROWS - 1
        );

        pageSegments.push({
          start: currentDataRow,
          end: pageEnd
        });

        currentDataRow = pageEnd + 1;
      }

      console.log(
        `Page-aware merging enabled. ` +
        `Pagination calculated: ${pageSegments.length} pages.`
      );

      // Apply merges separately on every page.
      for (const page of pageSegments) {

        // Column B = Material
        mergeWithinRange(
          1,
          page.start,
          page.end
        );

        // Column C = Batch nr.
        mergeWithinRange(
          2,
          page.start,
          page.end
        );
      }
    }

    // ----------------------------------------------------------
    // OPTION 2: NORMAL MERGING (NO PAGE SPLITTING)
    // ----------------------------------------------------------

    else {

      console.log(
        "Page-aware merging disabled. " +
        "Material and batch merges will continue " +
        "across print-page boundaries."
      );

      // Merge the entire material column as one continuous range.
      mergeWithinRange(
        1,
        0,
        outputRows.length - 1
      );

      // Merge the entire batch column as one continuous range.
      // Batch merges still respect material boundaries.
      mergeWithinRange(
        2,
        0,
        outputRows.length - 1
      );
    }
  }


  // ============================================================
  // COLUMN WIDTHS
  // ============================================================

  // Column widths are worksheet-wide.
  // B and C = approximately 130 px.
  // D, E and F = approximately 280 px.

  sheet.getRange("A:A").getFormat().setColumnWidth(45);

  sheet.getRange("B:B").getFormat().setColumnWidth(97.5);
  sheet.getRange("C:C").getFormat().setColumnWidth(97.5);

  sheet.getRange("D:D").getFormat().setColumnWidth(210);
  sheet.getRange("E:E").getFormat().setColumnWidth(210);
  sheet.getRange("F:F").getFormat().setColumnWidth(210);

  // ============================================================
  // BORDERS
  // ============================================================

  const lastRow = 8 + Math.max(outputRows.length, 1);

  const fullRange = sheet.getRange(`A1:F${lastRow}`);

  const borderIndexes = [
    ExcelScript.BorderIndex.edgeTop,
    ExcelScript.BorderIndex.edgeBottom,
    ExcelScript.BorderIndex.edgeLeft,
    ExcelScript.BorderIndex.edgeRight,
    ExcelScript.BorderIndex.insideHorizontal,
    ExcelScript.BorderIndex.insideVertical
  ];

  for (const borderIndex of borderIndexes) {
    const border = fullRange
      .getFormat()
      .getRangeBorder(borderIndex);

    border.setStyle(
      ExcelScript.BorderLineStyle.continuous
    );

    border.setColor("000000");

    border.setWeight(
      ExcelScript.BorderWeight.thin
    );
  }

  // ============================================================
  // PRINT SETTINGS
  // ============================================================

  const pageLayout = sheet.getPageLayout();

  // Set print area to the complete report
  pageLayout.setPrintArea(`A1:F${lastRow}`);

  // Landscape orientation
  pageLayout.setOrientation(
    ExcelScript.PageOrientation.landscape
  );

  // Repeat table headings (row 8) on every printed page
  pageLayout.setPrintTitleRows("$8:$8");

  // A4 paper
  pageLayout.setPaperSize(
    ExcelScript.PaperType.a4
  );

  // Optional print margins (in points)
  pageLayout.setTopMargin(28);
  pageLayout.setBottomMargin(28);
  pageLayout.setLeftMargin(20);
  pageLayout.setRightMargin(20);

  // ============================================================
  // FINAL TOUCHES
  // ============================================================

  sheet.getFreezePanes().freezeRows(8);
  sheet.getRange("A1").select();

  console.log(
    `Done! ${outputRows.length} unique rows, ` +
    `${currentNr} material groups.`
  );

  // Set the sheet tab color to red
  sheet.setTabColor("#73e9d7");
}