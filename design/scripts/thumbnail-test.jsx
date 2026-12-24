// Proves Photoshop can be scripted: builds a layered 1280x720 file, swaps the
// headline and exports two PNGs. Only touches the document it creates.
// run.sh sets SCRIPT_ARGS. Argument 1: output folder.
(function (args) {
  var out = args[0];
  var prev = app.documents.length ? app.activeDocument : null;
  var before = app.documents.length;
  var units = app.preferences.rulerUnits, type = app.preferences.typeUnits, dialogs = app.displayDialogs;
  var doc = null;

  function rgb(r, g, b) {
    var c = new SolidColor();
    c.rgb.red = r; c.rgb.green = g; c.rgb.blue = b;
    return c;
  }
  function png(name) {
    var o = new PNGSaveOptions();
    o.compression = 9;
    doc.saveAs(new File(out + "/" + name), o, true, Extension.LOWERCASE);
  }

  try {
    app.preferences.rulerUnits = Units.PIXELS;
    app.preferences.typeUnits = TypeUnits.PIXELS;
    app.displayDialogs = DialogModes.NO;

    doc = app.documents.add(1280, 720, 72, "ye-thumbnail-test", NewDocumentMode.RGB, DocumentFill.WHITE);

    var bg = doc.artLayers.add();
    bg.name = "Image placeholder";
    doc.selection.selectAll();
    doc.selection.fill(rgb(38, 50, 56));
    doc.selection.deselect();

    var t = doc.artLayers.add();
    t.kind = LayerKind.TEXT;
    t.name = "Headline";
    t.textItem.font = "HelveticaNeue-Bold";
    t.textItem.size = 130;
    t.textItem.color = rgb(255, 255, 255);
    t.textItem.position = [80, 400];
    t.textItem.contents = "TEST ONE";

    var psd = new PhotoshopSaveOptions();
    psd.layers = true;
    doc.saveAs(new File(out + "/thumbnail-test.psd"), psd, true, Extension.LOWERCASE);
    png("thumbnail-test-1.png");
    t.textItem.contents = "TEST TWO";
    png("thumbnail-test-2.png");
  } catch (e) {
    return "FAILED line " + e.line + ": " + e.message;
  } finally {
    if (doc) doc.close(SaveOptions.DONOTSAVECHANGES);
    app.preferences.rulerUnits = units;
    app.preferences.typeUnits = type;
    app.displayDialogs = dialogs;
    if (prev) app.activeDocument = prev;
  }
  return "ok, open documents before " + before + ", after " + app.documents.length;
})(SCRIPT_ARGS);
