/* Word bibliography source types, fields and style identifiers. The field lists and
 * default visibility were measured in Word for Mac 16.115.2 (English). */
(function () {
  'use strict';
  const L = window.L;
  const styles = [
    { id: "apa", label: L.N("APA"), edition: L.N("Sixth Edition"), file: "APASixthEditionOfficeOnline.xsl" },
    { id: "chicago", label: L.N("Chicago"), edition: L.N("Sixteenth Edition"), file: "CHICAGO.XSL" },
    { id: "gb7714", label: L.N("GB7714"), edition: "2005", file: "GB.XSL" },
    { id: "gostName", label: L.N("GOST - Name Sort"), edition: "2003", file: "GostName.XSL" },
    { id: "gostTitle", label: L.N("GOST - Title Sort"), edition: "2003", file: "GostTitle.XSL" },
    { id: "harvard", label: L.N("Harvard - Anglia"), edition: "2008", file: "HarvardAnglia2008OfficeOnline.xsl" },
    { id: "ieee", label: L.N("IEEE"), edition: "2006", file: "IEEE2006OfficeOnline.xsl" },
    { id: "isoDate", label: L.N("ISO 690 - First Element and Date"), edition: "1987", file: "ISO690.XSL" },
    { id: "isoNumber", label: L.N("ISO 690 - Numerical Reference"), edition: "1987", file: "ISO690Nmerical.XSL" },
    { id: "mla", label: L.N("MLA"), edition: L.N("Seventh Edition"), file: "MLASeventhEditionOfficeOnline.xsl" },
    { id: "sist", label: L.N("SIST02"), edition: "2003", file: "SIST02.XSL" },
    { id: "turabian", label: L.N("Turabian"), edition: L.N("Sixth Edition"), file: "TURABIAN.XSL" },
    { id: L.gbt7714.numeric, label: L.N("GB/T 7714—2025"), edition: L.N("Numeric"), file: "Melina-GBT7714-2025-Numeric.xsl" },
    { id: L.gbt7714.authorDate, label: L.N("GB/T 7714—2025"), edition: L.N("Author–Date"), file: "Melina-GBT7714-2025-AuthorDate.xsl" },
  ];
  // Each source lists its available fields in form order, followed by the default field indexes for each style above.
  const sources = {
    Book: { label: L.N("Book"), fields: [
      ["role:Author", L.N("Author"), true],
      ["Title", L.N("Title")],
      ["City", L.N("City")],
      ["StateProvince", L.N("State/Province")],
      ["CountryRegion", L.N("Country/Region")],
      ["Publisher", L.N("Publisher")],
      ["Year", L.N("Year")],
      ["Volume", L.N("Volume")],
      ["NumberVolumes", L.N("Number of volumes")],
      ["Pages", L.N("Pages")],
      ["role:Editor", L.N("Editor")],
      ["role:Translator", L.N("Translator")],
      ["ShortTitle", L.N("Short title")],
      ["StandardNumber", L.N("Standard number")],
      ["Edition", L.N("Edition")],
      ["Comments", L.N("Comments")],
    ], defaults: [
      [0, 1, 2, 5, 6], // apa
      [0, 1, 2, 5, 6], // chicago
      [0, 1, 2, 5, 6, 13], // gb7714
      [0, 1, 2, 5, 6, 7], // gostName
      [0, 1, 2, 5, 6, 7], // gostTitle
      [0, 1, 2, 5, 6, 14], // harvard
      [0, 1, 2, 5, 6], // ieee
      [0, 1, 2, 5, 6, 13], // isoDate
      [0, 1, 2, 5, 6, 13], // isoNumber
      [0, 1, 2, 5, 6], // mla
      [0, 1, 5, 6], // sist
      [0, 1, 2, 5, 6], // turabian
    ] },
    BookSection: { label: L.N("Book section"), fields: [
      ["role:Author", L.N("Author"), true],
      ["Title", L.N("Title")],
      ["role:BookAuthor", L.N("Book author")],
      ["BookTitle", L.N("Book title")],
      ["City", L.N("City")],
      ["StateProvince", L.N("State/Province")],
      ["CountryRegion", L.N("Country/Region")],
      ["Publisher", L.N("Publisher")],
      ["Year", L.N("Year")],
      ["Volume", L.N("Volume")],
      ["NumberVolumes", L.N("Number of volumes")],
      ["Pages", L.N("Pages")],
      ["role:Editor", L.N("Editor")],
      ["role:Translator", L.N("Translator")],
      ["ShortTitle", L.N("Short title")],
      ["StandardNumber", L.N("Standard number")],
      ["Edition", L.N("Edition")],
      ["Comments", L.N("Comments")],
    ], defaults: [
      [0, 1, 2, 3, 4, 7, 8, 11], // apa
      [0, 1, 2, 3, 4, 7, 8, 11], // chicago
      [0, 1, 2, 3, 4, 7, 8], // gb7714
      [0, 1, 2, 3, 4, 7, 8, 9], // gostName
      [0, 1, 2, 3, 4, 7, 8, 9], // gostTitle
      [0, 1, 3, 4, 7, 8, 11, 12], // harvard
      [0, 1, 3, 4, 7, 8, 11], // ieee
      [0, 1, 2, 3, 4, 7, 8], // isoDate
      [0, 1, 2, 3, 4, 7, 8], // isoNumber
      [0, 1, 2, 3, 4, 7, 8, 11], // mla
      [0, 3, 7, 8, 11], // sist
      [0, 1, 2, 3, 4, 7, 8, 11], // turabian
    ] },
    JournalArticle: { label: L.N("Article in a journal"), fields: [
      ["role:Author", L.N("Author"), true],
      ["Title", L.N("Title")],
      ["JournalName", L.N("Journal name")],
      ["Publisher", L.N("Publisher")],
      ["City", L.N("City")],
      ["Year", L.N("Year")],
      ["Month", L.N("Month")],
      ["Day", L.N("Day")],
      ["Volume", L.N("Volume")],
      ["Issue", L.N("Issue")],
      ["Pages", L.N("Pages")],
      ["role:Editor", L.N("Editor")],
      ["ShortTitle", L.N("Short title")],
      ["StandardNumber", L.N("Standard number")],
      ["Comments", L.N("Comments")],
    ], defaults: [
      [0, 1, 2, 5, 10], // apa
      [0, 1, 2, 5, 10], // chicago
      [0, 1, 3, 4, 5, 8, 9, 13], // gb7714
      [0, 1, 3, 4, 5, 8, 9], // gostName
      [0, 1, 3, 4, 5, 8, 9], // gostTitle
      [0, 1, 2, 5, 8, 9, 10], // harvard
      [0, 1, 2, 5, 8, 9, 10], // ieee
      [0, 1, 3, 4, 5, 8, 9, 13], // isoDate
      [0, 1, 3, 4, 5, 8, 9, 13], // isoNumber
      [0, 1, 2, 5, 10], // mla
      [0, 1, 3, 4, 5, 8, 9, 13], // sist
      [0, 1, 2, 5, 10], // turabian
    ] },
    ArticleInAPeriodical: { label: L.N("Article in periodical"), fields: [
      ["role:Author", L.N("Author"), true],
      ["Title", L.N("Title")],
      ["PeriodicalTitle", L.N("Periodical Title")],
      ["Publisher", L.N("Publisher")],
      ["City", L.N("City")],
      ["Year", L.N("Year")],
      ["Month", L.N("Month")],
      ["Day", L.N("Day")],
      ["Volume", L.N("Volume")],
      ["Issue", L.N("Issue")],
      ["Pages", L.N("Pages")],
      ["role:Editor", L.N("Editor")],
      ["ShortTitle", L.N("Short title")],
      ["Edition", L.N("Edition")],
      ["StandardNumber", L.N("Standard number")],
      ["Comments", L.N("Comments")],
    ], defaults: [
      [0, 1, 2, 5, 6, 7, 10], // apa
      [0, 1, 2, 5, 6, 7, 10], // chicago
      [0, 1, 2, 5, 8, 9, 13], // gb7714
      [0, 1, 2, 3, 4, 5, 8, 9, 13], // gostName
      [0, 1, 2, 3, 4, 5, 8, 9, 13], // gostTitle
      [0, 1, 2, 5, 6, 7, 10], // harvard
      [0, 1, 2, 5, 6, 7, 10], // ieee
      [0, 1, 2, 5, 8, 9, 13], // isoDate
      [0, 1, 2, 5, 8, 9, 13], // isoNumber
      [0, 1, 2, 5, 6, 7, 10], // mla
      [0, 1, 2, 5, 8, 9, 13], // sist
      [0, 1, 2, 5, 6, 7, 10], // turabian
    ] },
    ConferenceProceedings: { label: L.N("Conference proceedings"), fields: [
      ["role:Author", L.N("Author"), true],
      ["Title", L.N("Title")],
      ["ConferenceName", L.N("Conference publication name")],
      ["Publisher", L.N("Publisher")],
      ["City", L.N("City")],
      ["Volume", L.N("Volume")],
      ["Year", L.N("Year")],
      ["Pages", L.N("Pages")],
      ["role:Editor", L.N("Editor")],
      ["ShortTitle", L.N("Short title")],
      ["StandardNumber", L.N("Standard number")],
      ["Comments", L.N("Comments")],
    ], defaults: [
      [0, 1, 2, 3, 4, 6, 7], // apa
      [0, 1, 2, 3, 4, 6, 7], // chicago
      [0, 1, 3, 4, 6, 10], // gb7714
      [0, 1, 2, 3, 4, 5, 6], // gostName
      [0, 1, 2, 3, 4, 5, 6], // gostTitle
      [0, 1, 3, 4, 6], // harvard
      [0, 1, 2, 4, 6], // ieee
      [0, 1, 3, 4, 6, 10], // isoDate
      [0, 1, 3, 4, 6, 10], // isoNumber
      [0, 1, 2, 3, 4, 6, 7, 8], // mla
      [0, 1, 2, 3, 6, 7, 8], // sist
      [0, 1, 2, 3, 4, 6, 7], // turabian
    ] },
    Report: { label: L.N("Report"), fields: [
      ["role:Author", L.N("Author"), true],
      ["Title", L.N("Title")],
      ["Institution", L.N("Institution")],
      ["Department", L.N("Department")],
      ["Publisher", L.N("Publisher")],
      ["City", L.N("City")],
      ["ThesisType", L.N("Report type")],
      ["Year", L.N("Year")],
      ["Pages", L.N("Pages")],
      ["ShortTitle", L.N("Short title")],
      ["StandardNumber", L.N("Standard number")],
      ["Comments", L.N("Comments")],
    ], defaults: [
      [0, 1, 4, 5, 7], // apa
      [0, 1, 4, 5, 6, 7], // chicago
      [0, 1, 4, 5, 7, 10], // gb7714
      [0, 1, 4, 5, 7], // gostName
      [0, 1, 4, 5, 7], // gostTitle
      [0, 1, 4, 5, 7], // harvard
      [0, 1, 4, 5, 7], // ieee
      [0, 1, 4, 5, 7, 10], // isoDate
      [0, 1, 4, 5, 7, 10], // isoNumber
      [0, 1, 4, 5, 6, 7], // mla
      [0, 1, 7], // sist
      [0, 1, 4, 5, 6, 7], // turabian
    ] },
    InternetSite: { label: L.N("Web site"), fields: [
      ["role:Author", L.N("Author"), true],
      ["Title", L.N("Name of Web page")],
      ["InternetSiteTitle", L.N("Name of Web site")],
      ["URL", L.N("URL")],
      ["role:ProducerName", L.N("Producer name")],
      ["ProductionCompany", L.N("Production company")],
      ["Year", L.N("Year")],
      ["Month", L.N("Month")],
      ["Day", L.N("Day")],
      ["YearAccessed", L.N("Year accessed")],
      ["MonthAccessed", L.N("Month accessed")],
      ["DayAccessed", L.N("Day accessed")],
      ["role:Editor", L.N("Editor")],
      ["ShortTitle", L.N("Short title")],
      ["Version", L.N("Version")],
      ["StandardNumber", L.N("Standard number")],
      ["Comments", L.N("Comments")],
    ], defaults: [
      [0, 1, 2, 3, 6, 7, 8], // apa
      [0, 1, 3, 6, 7, 8, 9, 10, 11], // chicago
      [0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 15], // gb7714
      [0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 14], // gostName
      [0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 14], // gostTitle
      [0, 1, 3, 6, 9, 10, 11], // harvard
      [0, 1, 3, 5, 6, 7, 8, 9, 10, 11], // ieee
      [0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 15], // isoDate
      [0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 15], // isoNumber
      [0, 1, 6, 7, 8, 9, 10, 11], // mla
      [0, 1, 3, 9, 10, 11], // sist
      [0, 1, 3, 6, 7, 8, 9, 10, 11], // turabian
    ] },
    DocumentFromInternetSite: { label: L.N("Document From Web site"), fields: [
      ["role:Author", L.N("Author"), true],
      ["Title", L.N("Name of Web page")],
      ["InternetSiteTitle", L.N("Name of Web site")],
      ["URL", L.N("URL")],
      ["role:ProducerName", L.N("Producer name")],
      ["ProductionCompany", L.N("Production company")],
      ["Year", L.N("Year")],
      ["Month", L.N("Month")],
      ["Day", L.N("Day")],
      ["YearAccessed", L.N("Year accessed")],
      ["MonthAccessed", L.N("Month accessed")],
      ["DayAccessed", L.N("Day accessed")],
      ["role:Editor", L.N("Editor")],
      ["ShortTitle", L.N("Short title")],
      ["Version", L.N("Version")],
      ["StandardNumber", L.N("Standard number")],
      ["Comments", L.N("Comments")],
    ], defaults: [
      [0, 1, 2, 3, 6, 7, 8], // apa
      [0, 1, 2, 3, 6, 7, 8, 9, 10, 11], // chicago
      [0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 15], // gb7714
      [0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 14], // gostName
      [0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 14], // gostTitle
      [0, 1, 3, 6, 7, 8, 9, 10, 11], // harvard
      [0, 1, 3, 6, 7, 8, 9, 10, 11], // ieee
      [0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 15], // isoDate
      [0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 15], // isoNumber
      [0, 1, 2, 6, 7, 8, 9, 10, 11], // mla
      [0, 1, 3, 9, 10, 11], // sist
      [0, 1, 2, 3, 6, 7, 8, 9, 10, 11], // turabian
    ] },
    ElectronicSource: { label: L.N("Electronic source"), fields: [
      ["role:Author", L.N("Author"), true],
      ["Title", L.N("Title")],
      ["PublicationTitle", L.N("Publication title")],
      ["City", L.N("City")],
      ["StateProvince", L.N("State/Province")],
      ["CountryRegion", L.N("Country/Region")],
      ["role:ProducerName", L.N("Producer name")],
      ["ProductionCompany", L.N("Production company")],
      ["role:Editor", L.N("Editor")],
      ["role:Translator", L.N("Translator")],
      ["Year", L.N("Year")],
      ["Month", L.N("Month")],
      ["Day", L.N("Day")],
      ["Medium", L.N("Medium|bibliography")],
      ["Volume", L.N("Volume")],
      ["Edition", L.N("Edition")],
      ["Publisher", L.N("Publisher")],
      ["ShortTitle", L.N("Short title")],
      ["StandardNumber", L.N("Standard number")],
      ["Comments", L.N("Comments")],
    ], defaults: [
      [0, 1, 3, 4, 5, 10, 11, 12], // apa
      [0, 1, 3, 10, 11, 12], // chicago
      [0, 1, 3, 7, 10, 13, 18], // gb7714
      [0, 1, 3, 7, 10, 13, 14], // gostName
      [0, 1, 3, 7, 10, 13, 14], // gostTitle
      [0, 1, 3, 10, 16], // harvard
      [0, 1, 3, 10, 16], // ieee
      [0, 1, 3, 7, 10, 13, 18], // isoDate
      [0, 1, 3, 7, 10, 13, 18], // isoNumber
      [0, 1, 3, 10, 11, 12, 13], // mla
      [0, 1, 3, 7, 10, 13, 18], // sist
      [0, 1, 3, 10, 11, 12], // turabian
    ] },
    Art: { label: L.N("Art"), fields: [
      ["role:Artist", L.N("Artist")],
      ["Title", L.N("Title")],
      ["Institution", L.N("Institution")],
      ["PublicationTitle", L.N("Publication title")],
      ["City", L.N("City")],
      ["StateProvince", L.N("State/Province")],
      ["CountryRegion", L.N("Country/Region")],
      ["Publisher", L.N("Publisher")],
      ["Year", L.N("Year")],
      ["ShortTitle", L.N("Short title")],
      ["Pages", L.N("Pages")],
      ["Comments", L.N("Comments")],
    ], defaults: [
      [0, 1, 2, 3, 4], // apa
      [0, 1, 2, 3, 4, 8], // chicago
      [0, 1, 2, 4, 8], // gb7714
      [0, 1, 2, 4, 8], // gostName
      [0, 1, 2, 4, 8], // gostTitle
      [0, 1, 2, 8], // harvard
      [0, 1, 2, 8], // ieee
      [0, 1, 2, 4, 8], // isoDate
      [0, 1, 2, 4, 8], // isoNumber
      [0, 1, 2, 3, 4, 8], // mla
      [0, 1, 2, 4, 8], // sist
      [0, 1, 2, 3, 4, 8], // turabian
    ] },
    SoundRecording: { label: L.N("Sound recording"), fields: [
      ["role:Composer", L.N("Composer")],
      ["role:Conductor", L.N("Conductor")],
      ["role:Performer", L.N("Performer"), true],
      ["role:Artist", L.N("Artist")],
      ["Title", L.N("Title")],
      ["AlbumTitle", L.N("Album title")],
      ["City", L.N("City")],
      ["StateProvince", L.N("State/Province")],
      ["CountryRegion", L.N("Country/Region")],
      ["role:ProducerName", L.N("Producer name")],
      ["ProductionCompany", L.N("Production company")],
      ["Year", L.N("Year")],
      ["Medium", L.N("Medium|bibliography")],
      ["RecordingNumber", L.N("Recording number")],
      ["ShortTitle", L.N("Short title")],
      ["StandardNumber", L.N("Standard number")],
      ["Comments", L.N("Comments")],
    ], defaults: [
      [0, 2, 4, 6, 7, 8, 11], // apa
      [0, 1, 2, 4, 11], // chicago
      [3, 4, 5, 6, 10, 11, 12, 15], // gb7714
      [3, 4, 5, 6, 10, 11, 12], // gostName
      [3, 4, 5, 6, 10, 11, 12], // gostTitle
      [0, 4, 10, 11], // harvard
      [0, 4, 10, 11], // ieee
      [3, 4, 5, 6, 10, 11, 12, 15], // isoDate
      [3, 4, 5, 6, 10, 11, 12, 15], // isoNumber
      [0, 1, 2, 4, 5, 6, 11, 12], // mla
      [3, 4, 5, 6, 10, 11, 12, 15], // sist
      [0, 1, 2, 4, 11], // turabian
    ] },
    Performance: { label: L.N("Performance"), fields: [
      ["Title", L.N("Title")],
      ["role:Writer", L.N("Writer")],
      ["role:Performer", L.N("Performer"), true],
      ["role:Director", L.N("Director")],
      ["Theater", L.N("Theater")],
      ["City", L.N("City")],
      ["StateProvince", L.N("State/Province")],
      ["CountryRegion", L.N("Country/Region")],
      ["role:ProducerName", L.N("Producer name")],
      ["ProductionCompany", L.N("Production company")],
      ["Year", L.N("Year")],
      ["Month", L.N("Month")],
      ["Day", L.N("Day")],
      ["ShortTitle", L.N("Short title")],
      ["StandardNumber", L.N("Standard number")],
      ["Comments", L.N("Comments")],
    ], defaults: [
      [0, 1, 2, 4, 5, 6, 7, 10, 11, 12], // apa
      [0, 1, 2, 4, 5, 10, 11, 12], // chicago
      [0, 1, 4, 5, 9, 10, 14], // gb7714
      [0, 1, 4, 5, 9, 10], // gostName
      [0, 1, 4, 5, 9, 10], // gostTitle
      [0, 1, 5, 9, 10], // harvard
      [0, 1, 9, 10], // ieee
      [0, 1, 4, 5, 9, 10, 14], // isoDate
      [0, 1, 4, 5, 9, 10, 14], // isoNumber
      [0, 1, 2, 4, 5, 10, 11, 12], // mla
      [0, 1, 4, 5, 9, 10, 14], // sist
      [0, 1, 2, 4, 5, 10, 11, 12], // turabian
    ] },
    Film: { label: L.N("Film"), fields: [
      ["Title", L.N("Title")],
      ["role:Writer", L.N("Writer")],
      ["role:Performer", L.N("Performer"), true],
      ["role:Director", L.N("Director")],
      ["CountryRegion", L.N("Country/Region")],
      ["role:ProducerName", L.N("Producer name")],
      ["ProductionCompany", L.N("Production company")],
      ["Year", L.N("Year")],
      ["Medium", L.N("Medium|bibliography")],
      ["Distributor", L.N("Distributor")],
      ["ShortTitle", L.N("Short title")],
      ["StandardNumber", L.N("Standard number")],
      ["Comments", L.N("Comments")],
    ], defaults: [
      [0, 3, 7], // apa
      [0, 2, 3, 7], // chicago
      [0, 3, 6, 7], // gb7714
      [0, 3, 6, 7], // gostName
      [0, 3, 6, 7], // gostTitle
      [0, 3, 4, 6, 7], // harvard
      [0, 3, 4, 6, 7], // ieee
      [0, 3, 6, 7], // isoDate
      [0, 3, 6, 7], // isoNumber
      [0, 2, 3, 7, 8], // mla
      [0, 3, 6, 7], // sist
      [0, 2, 3, 7], // turabian
    ] },
    Interview: { label: L.N("Interview"), fields: [
      ["role:Interviewee", L.N("Interviewee")],
      ["Title", L.N("Title")],
      ["BroadcastTitle", L.N("Broadcast title")],
      ["role:Interviewer", L.N("Interviewer")],
      ["Year", L.N("Year")],
      ["Month", L.N("Month")],
      ["Day", L.N("Day")],
      ["role:Compiler", L.N("Compiler")],
      ["role:Editor", L.N("Editor")],
      ["role:Translator", L.N("Translator")],
      ["Publisher", L.N("Publisher")],
      ["Pages", L.N("Pages")],
      ["Broadcaster", L.N("Broadcaster")],
      ["Station", L.N("Station")],
      ["City", L.N("City")],
      ["StateProvince", L.N("State/Province")],
      ["CountryRegion", L.N("Country/Region")],
      ["ShortTitle", L.N("Short title")],
      ["StandardNumber", L.N("Standard number")],
      ["Comments", L.N("Comments")],
    ], defaults: [
      [0, 1, 3, 4, 5, 6], // apa
      [0, 1, 3, 4, 5, 6], // chicago
      [0, 1, 2, 4, 5, 6, 12, 13, 14], // gb7714
      [0, 1, 2, 4, 5, 6, 12, 13, 14], // gostName
      [0, 1, 2, 4, 5, 6, 12, 13, 14], // gostTitle
      [0, 1, 4, 5, 6], // harvard
      [0, 1, 4, 5, 6], // ieee
      [0, 1, 2, 4, 5, 6, 12, 13, 14], // isoDate
      [0, 1, 2, 4, 5, 6, 12, 13, 14], // isoNumber
      [0, 1, 3, 4, 5, 6], // mla
      [0, 1, 2, 4, 5, 6, 12, 13, 14], // sist
      [0, 1, 3, 4, 5, 6], // turabian
    ] },
    Patent: { label: L.N("Patent"), fields: [
      ["role:Inventor", L.N("Inventor")],
      ["Title", L.N("Title")],
      ["Year", L.N("Year")],
      ["Month", L.N("Month")],
      ["Day", L.N("Day")],
      ["Type", L.N("Type")],
      ["PatentNumber", L.N("Patent number")],
      ["CountryRegion", L.N("Country/Region")],
      ["role:Editor", L.N("Editor")],
      ["role:Translator", L.N("Translator")],
      ["ShortTitle", L.N("Short title")],
      ["Comments", L.N("Comments")],
    ], defaults: [
      [0, 2, 6, 7], // apa
      [0, 1, 2, 3, 4, 6, 7], // chicago
      [0, 1, 2, 3, 4, 5, 6, 7], // gb7714
      [0, 1, 2, 3, 4, 7], // gostName
      [0, 1, 2, 3, 4, 7], // gostTitle
      [0, 1, 2, 6, 7], // harvard
      [0, 1, 2, 3, 4, 6, 7], // ieee
      [0, 1, 2, 3, 4, 5, 6, 7], // isoDate
      [0, 1, 2, 3, 4, 5, 6, 7], // isoNumber
      [0, 1, 2, 3, 4, 6, 7], // mla
      [1, 2, 6], // sist
      [0, 1, 2, 3, 4, 6, 7], // turabian
    ] },
    Case: { label: L.N("Case"), fields: [
      ["role:Author", L.N("Author"), true],
      ["Title", L.N("Title")],
      ["CaseNumber", L.N("Case number")],
      ["Court", L.N("Court")],
      ["City", L.N("Location published")],
      ["Year", L.N("Year")],
      ["Month", L.N("Month")],
      ["Day", L.N("Day")],
      ["role:Reporter", L.N("Reporter")],
      ["role:Counsel", L.N("Counsel")],
      ["AbbreviatedCaseNumber", L.N("Abbreviated case number")],
      ["ShortTitle", L.N("Short title")],
      ["Comments", L.N("Comments")],
    ], defaults: [
      [1, 2, 3, 5, 6, 7], // apa
      [1, 2, 3, 5, 6, 7], // chicago
      [0, 1, 2, 3, 4, 5, 10], // gb7714
      [0, 1, 3, 4, 5], // gostName
      [0, 1, 3, 4, 5], // gostTitle
      [1, 5], // harvard
      [1, 5], // ieee
      [0, 1, 2, 3, 4, 5, 10], // isoDate
      [0, 1, 2, 3, 4, 5, 10], // isoNumber
      [1, 2, 3, 5, 6, 7], // mla
      [0, 1, 2, 3, 4, 5, 10], // sist
      [1, 2, 3, 5, 6, 7], // turabian
    ] },
    Misc: { label: L.N("Miscellaneous"), fields: [
      ["role:Author", L.N("Author"), true],
      ["Title", L.N("Title")],
      ["PublicationTitle", L.N("Publication title")],
      ["Medium", L.N("Media type")],
      ["Year", L.N("Year")],
      ["Month", L.N("Month")],
      ["Day", L.N("Day")],
      ["City", L.N("City")],
      ["StateProvince", L.N("State/Province")],
      ["CountryRegion", L.N("Country/Region")],
      ["Publisher", L.N("Publisher")],
      ["Pages", L.N("Pages")],
      ["Volume", L.N("Volume")],
      ["Edition", L.N("Edition")],
      ["Issue", L.N("Issue")],
      ["role:Editor", L.N("Editor")],
      ["role:Translator", L.N("Translator")],
      ["role:Compiler", L.N("Compiler")],
      ["ShortTitle", L.N("Short title")],
      ["StandardNumber", L.N("Standard number")],
      ["Comments", L.N("Comments")],
    ], defaults: [
      [0, 1, 2, 4, 5, 6, 7, 8, 9, 10], // apa
      [0, 1, 2, 4, 5, 6, 7, 10], // chicago
      [0, 1, 2, 4, 7, 10, 12, 14, 19], // gb7714
      [0, 1, 2, 4, 7, 10, 12, 14], // gostName
      [0, 1, 2, 4, 7, 10, 12, 14], // gostTitle
      [0, 1, 4, 7, 10], // harvard
      [0, 1, 4, 7, 10], // ieee
      [0, 1, 2, 4, 7, 10, 12, 14, 19], // isoDate
      [0, 1, 2, 4, 7, 10, 12, 14, 19], // isoNumber
      [0, 1, 2, 3, 4, 5, 6, 7, 10], // mla
      [0, 1, 2, 4, 7, 10, 12, 14, 19], // sist
      [0, 1, 2, 4, 5, 6, 7, 10], // turabian
    ] },
  };
  L.bibliographyData = { styles, sources };
})();
