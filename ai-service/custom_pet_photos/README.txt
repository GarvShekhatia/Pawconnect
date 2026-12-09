Place your own dog and cat test photos here with ONE subfolder per individual animal
(each folder should contain at least 2 different photographs of that animal), e.g.:

custom_pet_photos/
  milo_dog/
    photo1.jpg
    photo2.jpg
  luna_cat/
    photo1.jpg
    photo2.jpg

Then run:
  cd ai-service
  $env:TORCH_HOME="$PWD\model_weights"
  $env:HF_HOME="$PWD\model_weights\hf_cache"
  .\.venv\Scripts\python.exe -m app.eval.compare_embeddings --custom-dir .\custom_pet_photos
