import {ButtonUni} from './Button'
import { CardUni } from './Card'
import { SearchBar } from './SearchBar'
import { ExamOption, ExamOptions } from './ExamOption'
import { SegmentedControl, SegmentedOption } from './SegmentControl'
import { ExamInput } from './ExamInput'
import MiniButtonUni from './MiniUni'


function Testing() {
  return (
    <>
        {/* <div>
        <NavigationListActive to="/admin">
            <NavigationListTextActive>
                Dashboard
            </NavigationListTextActive>

            <NavigationListIconActive>
                <i className="fi fi-rr-house-blank" />
            </NavigationListIconActive>
        </NavigationListActive>
        </div>

        <div>
        <NavigationListOff to="/admin">
            <NavigationListTextOff>
                Dashboard
            </NavigationListTextOff>

            <NavigationListIconOff>
                <i className="fi fi-rr-house-blank" />
            </NavigationListIconOff>
        </NavigationListOff>
        </div> */}
        
        <div>
            <ButtonUni> Lihat Hasil </ButtonUni>
            <ButtonUni className='bg-th-rose text-th-rose-darker'> Mulai Ujian </ButtonUni>
        </div>

        <div>
            <CardUni className='border-th-rose p-'>
                
            </CardUni>
        </div>

        <div>
            <SearchBar></SearchBar>
        </div>

        <ExamOptions>
            <ExamOption>True</ExamOption>
            <ExamOption>False</ExamOption>
            <ExamOption>Middle</ExamOption>
        </ExamOptions>

        <SegmentedControl>
            <SegmentedOption>Semua</SegmentedOption>
            <SegmentedOption>SAS</SegmentedOption>
            <SegmentedOption>STA</SegmentedOption>
        </SegmentedControl>

        <ExamInput></ExamInput>

        <MiniButtonUni>1</MiniButtonUni>
    </>

  )
}

export default Testing
