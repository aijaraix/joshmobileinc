# HEIC decoder fixture

`test-heic-images-image1.heic` is a 2.99 MB real HEIC sample supplied for this PR's decoder integration test. It is copied from the sample URL linked in the PR work order:

https://github.com/tigranbs/test-heic-images/raw/master/image1.heic

The test decodes the file through `libheif-js` WebAssembly in Node and checks the returned pixel dimensions and data. This file contains no Josh Mobile customer data.
